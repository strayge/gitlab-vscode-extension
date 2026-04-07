import * as vscode from 'vscode';
import { handleError } from '../../../common/errors/handle_error';
import { CustomQuery } from '../../../common/gitlab/custom_query';
import { CustomQueryType } from '../../../common/gitlab/custom_query_type';
import { avatarCacheService } from '../../gitlab/avatar_cache';
import { getGitLabService } from '../../gitlab/get_gitlab_service';
import { mrApprovalsService } from '../../gitlab/mr_approvals_service';
import { mrDiscussionSummaryService } from '../../gitlab/mr_discussion_summary_service';
import { ProjectInRepository } from '../../gitlab/new_project';
import { ReviewedFilesService } from '../../review/reviewed_files';
import { ErrorItem } from './error_item';
import { ExternalUrlItem } from './external_url_item';
import { ItemModel } from './item_model';
import { IssueItem } from './issue_item';
import { MrItemModel } from './mr_item_model';
import { VulnerabilityItem } from './vulnerability_item';

const resolveAvatarUris = async (mrs: RestMr[], concurrency = 5): Promise<Map<number, vscode.Uri>> => {
  const avatarUris = new Map<number, vscode.Uri>();

  let nextIndex = 0;
  const worker = async (): Promise<void> => {
    const mr = mrs[nextIndex];
    nextIndex += 1;
    if (!mr) return;

    const avatarUrl = mr.author.avatar_url;
    if (avatarUrl) {
      const avatarUri = await avatarCacheService.getAvatarUri(avatarUrl);
      if (avatarUri) avatarUris.set(mr.id, avatarUri);
    }

    await worker();
  };

  await Promise.all(
    Array.from({ length: Math.min(concurrency, mrs.length) }, async () => worker()),
  );

  return avatarUris;
};

export class CustomQueryItemModel extends ItemModel {
  #projectInRepository: ProjectInRepository;

  #customQuery: CustomQuery;

  #reviewedFilesService?: ReviewedFilesService;

  #children?: vscode.TreeItem[] | ItemModel[];

  constructor(
    customQuery: CustomQuery,
    projectInRepository: ProjectInRepository,
    reviewedFilesService?: ReviewedFilesService,
  ) {
    super();
    this.#projectInRepository = projectInRepository;
    this.#customQuery = customQuery;
    this.#reviewedFilesService = reviewedFilesService;
  }

  getTreeItem(): vscode.TreeItem {
    const item = new vscode.TreeItem(
      this.#customQuery.name,
      vscode.TreeItemCollapsibleState.Collapsed,
    );
    item.iconPath = new vscode.ThemeIcon('filter');
    return item;
  }

  async #getProjectIssues(): Promise<vscode.TreeItem[] | ItemModel[]> {
    const issues = await getGitLabService(this.#projectInRepository).getIssuables(
      this.#customQuery,
      this.#projectInRepository.project,
    );
    if (issues.length === 0) {
      const noItemText = this.#customQuery.noItemText || 'No items found.';
      return [new vscode.TreeItem(noItemText)];
    }

    const { MR, ISSUE, SNIPPET, EPIC, VULNERABILITY } = CustomQueryType;
    switch (this.#customQuery.type) {
      case MR: {
        const mergeRequests = issues as RestMr[];
        const [approvalSummaries, discussionSummaries] = await Promise.all([
          mrApprovalsService.getApprovalSummaries(this.#projectInRepository, mergeRequests),
          mrDiscussionSummaryService.getDiscussionSummaries(this.#projectInRepository, mergeRequests),
        ]);
        const avatarUris = await resolveAvatarUris(mergeRequests);
        const mrModelsWithApprovals = mergeRequests.map((mr: RestMr) =>
          new MrItemModel(
            mr,
            this.#projectInRepository,
            this.#reviewedFilesService,
            approvalSummaries.get(mr.id),
            discussionSummaries.get(mr.id),
            avatarUris.get(mr.id),
          ),
        );
        this.setDisposableChildren(mrModelsWithApprovals);
        return mrModelsWithApprovals;
      }
      case ISSUE:
        return issues.map(
          (issue: RestIssuable) =>
            new IssueItem(issue, this.#projectInRepository.pointer.repository.rootFsPath),
        );
      case SNIPPET:
        return issues.map(
          (snippet: RestIssuable) =>
            new ExternalUrlItem(`$${snippet.id} · ${snippet.title}`, snippet.web_url),
        );
      case EPIC:
        return issues.map(
          (epic: RestIssuable) => new ExternalUrlItem(`&${epic.iid} · ${epic.title}`, epic.web_url),
        );
      case VULNERABILITY:
        return issues.map((v: RestVulnerability) => new VulnerabilityItem(v));
      default:
        throw new Error(`unknown custom query type ${this.#customQuery.type}`);
    }
  }

  async getChildren(): Promise<vscode.TreeItem[] | ItemModel[]> {
    if (this.#children) {
      return this.#children;
    }

    try {
      this.#children = await this.#getProjectIssues();
      return this.#children;
    } catch (e) {
      handleError(e);
      return [new ErrorItem()];
    }
  }

  invalidateChildren(): void {
    const children = this.#children;
    this.#children = undefined;
    children
      ?.filter((child): child is MrItemModel => child instanceof MrItemModel)
      .forEach(child => child.invalidateChildren());
  }
}
