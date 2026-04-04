import { log } from '../../common/log';
import { GqlDiscussion } from './graphql/get_discussions';
import {
  getMrDiscussionCounts,
  GetMrDiscussionCountsResult,
} from './graphql/get_mr_discussion_counts';
import { getGitLabService } from './get_gitlab_service';
import { ProjectInRepository } from './new_project';

export interface MrDiscussionSummary {
  resolvedCount: number;
  totalCount: number;
}

const getErrorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error));

const getNamespaceWithPath = (mr: RestMr) => mr.references.full.split(/[#!]/)[0];

const makeMrDiscussionCacheKey = (projectInRepository: ProjectInRepository, mr: RestMr) =>
  `${projectInRepository.account.id}:${mr.project_id}:${mr.iid}`;

const isResolvableDiscussion = (discussion: GqlDiscussion): boolean => discussion.resolvable;

export class MrDiscussionSummaryService {
  #discussionSummaryCache = new Map<string, Promise<MrDiscussionSummary | undefined>>();

  clear(): void {
    this.#discussionSummaryCache.clear();
  }

  invalidateMr(projectInRepository: ProjectInRepository, mr: RestMr): void {
    this.#discussionSummaryCache.delete(makeMrDiscussionCacheKey(projectInRepository, mr));
  }

  invalidateProject(projectInRepository: ProjectInRepository): void {
    const prefix = `${projectInRepository.account.id}:${projectInRepository.project.restId}:`;
    [...this.#discussionSummaryCache.keys()]
      .filter(key => key.startsWith(prefix))
      .forEach(key => this.#discussionSummaryCache.delete(key));
  }

  async getDiscussionSummary(
    projectInRepository: ProjectInRepository,
    mr: RestMr,
  ): Promise<MrDiscussionSummary | undefined> {
    const key = makeMrDiscussionCacheKey(projectInRepository, mr);
    const cached = this.#discussionSummaryCache.get(key);
    if (cached) return cached;

    const request = this.#fetchDiscussionSummary(projectInRepository, mr);
    this.#discussionSummaryCache.set(key, request);

    try {
      return await request;
    } catch (e) {
      this.#discussionSummaryCache.delete(key);
      throw e;
    }
  }

  async getDiscussionSummaries(
    projectInRepository: ProjectInRepository,
    mrs: RestMr[],
    concurrency = 5,
  ): Promise<Map<number, MrDiscussionSummary>> {
    const summaries = new Map<number, MrDiscussionSummary>();
    let nextIndex = 0;
    const worker = async (): Promise<void> => {
      const mr = mrs[nextIndex];
      nextIndex += 1;
      if (!mr) return;

      const summary = await this.getDiscussionSummary(projectInRepository, mr);
      if (summary) summaries.set(mr.id, summary);

      await worker();
    };

    await Promise.all(
      Array.from({ length: Math.min(concurrency, mrs.length) }, async () => worker()),
    );

    return summaries;
  }

  async #fetchDiscussionSummary(
    projectInRepository: ProjectInRepository,
    mr: RestMr,
  ): Promise<MrDiscussionSummary | undefined> {
    const service = getGitLabService(projectInRepository);

    try {
      const result = await service.fetchFromApi<GetMrDiscussionCountsResult>(
        getMrDiscussionCounts(getNamespaceWithPath(mr), `${mr.iid}`),
      );
      const mergeRequest = result.project?.mergeRequest;
      if (mergeRequest) {
        return {
          resolvedCount: mergeRequest.resolvedDiscussionsCount,
          totalCount: mergeRequest.resolvableDiscussionsCount,
        };
      }
      log.warn(`MR discussion counts missing for ${mr.references.full}, falling back to discussion scan`);
    } catch (e) {
      log.warn(`Failed to fetch MR discussion counts for ${mr.references.full}, falling back`, e);
    }

    try {
      const discussions = await service.getDiscussions({ issuable: mr });
      const resolvableDiscussions = discussions.filter(isResolvableDiscussion);
      return {
        resolvedCount: resolvableDiscussions.filter(discussion => discussion.resolved).length,
        totalCount: resolvableDiscussions.length,
      };
    } catch (e) {
      if (e instanceof Error) {
        log.warn(`Failed to fetch MR discussion summary for ${mr.references.full}: ${getErrorMessage(e)}`);
        return undefined;
      }
      throw e;
    }
  }
}

export const mrDiscussionSummaryService = new MrDiscussionSummaryService();
