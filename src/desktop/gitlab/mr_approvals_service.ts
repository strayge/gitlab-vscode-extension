import { currentUserRequest } from '../../common/gitlab/api/get_current_user';
import { FetchError } from '../../common/errors/fetch_error';
import { log } from '../../common/log';
import { getMrApprovals } from './api/get_mr_approvals';
import { getGitLabServiceForAccount } from './get_gitlab_service';
import { ProjectInRepository } from './new_project';

export interface MrApprovalSummary {
  count: number;
  approvedByCurrentUser: boolean;
}

const getErrorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error));

const makeMrApprovalCacheKey = (projectInRepository: ProjectInRepository, mr: RestMr) =>
  `${projectInRepository.account.id}:${mr.project_id}:${mr.iid}`;

export class MrApprovalsService {
  #approvalSummaryCache = new Map<string, Promise<MrApprovalSummary | undefined>>();

  #currentUserCache = new Map<string, Promise<RestUser | undefined>>();

  clear(): void {
    this.#approvalSummaryCache.clear();
    this.#currentUserCache.clear();
  }

  invalidateMr(projectInRepository: ProjectInRepository, mr: RestMr): void {
    this.#approvalSummaryCache.delete(makeMrApprovalCacheKey(projectInRepository, mr));
  }

  invalidateProject(projectInRepository: ProjectInRepository): void {
    const prefix = `${projectInRepository.account.id}:${projectInRepository.project.restId}:`;
    [...this.#approvalSummaryCache.keys()]
      .filter(key => key.startsWith(prefix))
      .forEach(key => this.#approvalSummaryCache.delete(key));
  }

  async getApprovalSummary(
    projectInRepository: ProjectInRepository,
    mr: RestMr,
  ): Promise<MrApprovalSummary | undefined> {
    const key = makeMrApprovalCacheKey(projectInRepository, mr);
    const cached = this.#approvalSummaryCache.get(key);
    if (cached) return cached;

    const request = this.#fetchApprovalSummary(projectInRepository, mr);
    this.#approvalSummaryCache.set(key, request);

    try {
      return await request;
    } catch (e) {
      this.#approvalSummaryCache.delete(key);
      throw e;
    }
  }

  async getApprovalSummaries(
    projectInRepository: ProjectInRepository,
    mrs: RestMr[],
    concurrency = 5,
  ): Promise<Map<number, MrApprovalSummary>> {
    const summaries = new Map<number, MrApprovalSummary>();
    for (let i = 0; i < mrs.length; i += concurrency) {
      const chunk = mrs.slice(i, i + concurrency);
      const chunkSummaries = await Promise.all(
        chunk.map(async mr => ({ mr, summary: await this.getApprovalSummary(projectInRepository, mr) })),
      );
      chunkSummaries.forEach(({ mr, summary }) => {
        if (summary) summaries.set(mr.id, summary);
      });
    }
    return summaries;
  }

  async #fetchApprovalSummary(
    projectInRepository: ProjectInRepository,
    mr: RestMr,
  ): Promise<MrApprovalSummary | undefined> {
    const service = getGitLabServiceForAccount(projectInRepository.account);

    try {
      const [approvals, currentUser] = await Promise.all([
        service.fetchFromApi(getMrApprovals(mr)),
        this.#getCurrentUser(projectInRepository),
      ]);

      const count = approvals.approved_by.length;
      const approvedByCurrentUser = Boolean(
        currentUser &&
          approvals.approved_by.some(
            approval =>
              approval.user.id === currentUser.id || approval.user.username === currentUser.username,
          ),
      );

      return { count, approvedByCurrentUser };
    } catch (e) {
      if (this.#shouldIgnoreError(e) || e instanceof Error) {
        log.warn(`Failed to fetch MR approvals for ${mr.references.full}: ${getErrorMessage(e)}`);
        return undefined;
      }
      throw e;
    }
  }

  #getCurrentUser(projectInRepository: ProjectInRepository): Promise<RestUser | undefined> {
    const cached = this.#currentUserCache.get(projectInRepository.account.id);
    if (cached) return cached;

    const request = getGitLabServiceForAccount(projectInRepository.account)
      .fetchFromApi(currentUserRequest)
      .catch(e => {
        if (this.#shouldIgnoreError(e) || e instanceof Error) {
          log.warn(
            `Failed to fetch current user for ${projectInRepository.account.instanceUrl}: ${getErrorMessage(e)}`,
          );
          return undefined;
        }
        throw e;
      });

    this.#currentUserCache.set(projectInRepository.account.id, request);
    return request;
  }

  #shouldIgnoreError(error: unknown): error is FetchError {
    return error instanceof FetchError && [403, 404].includes(error.status);
  }
}

export const mrApprovalsService = new MrApprovalsService();
