import * as vscode from 'vscode';
import { handleError } from '../../../common/errors/handle_error';
import { CustomQuery } from '../../../common/gitlab/custom_query';
import { CustomQueryType } from '../../../common/gitlab/custom_query_type';
import { ProjectInRepository } from '../../gitlab/new_project';
import { getGitLabService } from '../../gitlab/get_gitlab_service';
import { mrApprovalsService } from '../../gitlab/mr_approvals_service';
import { ErrorItem } from './error_item';
import { MrItemModel } from './mr_item_model';
import { ExternalUrlItem } from './external_url_item';
import { IssueItem } from './issue_item';
import { VulnerabilityItem } from './vulnerability_item';
import { ItemModel } from './item_model';
import { avatarCacheService } from '../../gitlab/avatar_cache';
import { mrDiscussionSummaryService } from '../../gitlab/mr_discussion_summary_service';

const resolveAvatarUris = async (mrs: RestMr[], concurrency = 5): Promise<Map<number, vscode.Uri>> => {
  const avatarUris = new Map<number, vscode.Uri>();

  for (let i = 0; i < mrs.length; i += concurrency) {
    const chunk = mrs.slice(i, i + concurrency);
    const resolvedChunk = await Promise.all(
      chunk.map(async mr => {
        const avatarUrl = mr.author.avatar_url;
        if (!avatarUrl) return { id: mr.id, avatarUri: undefined };

        return { id: mr.id, avatarUri: await avatarCacheService.getAvatarUri(avatarUrl) };
      }),
    );

    resolvedChunk.forEach(({ id, avatarUri }) => {
      if (avatarUri) avatarUris.set(id, avatarUri);
    });
  }

  return avatarUris;
};

export class CustomQueryItemModel extends ItemModel {
  #projectInRepository: ProjectInRepository;

  #customQuery: CustomQuery;

  constructor(customQuery: CustomQuery, projectInRepository: ProjectInRepository) {
    super();
    this.#projectInRepository = projectInRepository;
    this.#customQuery = customQuery;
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
            undefined,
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
    try {
      return await this.#getProjectIssues();
    } catch (e) {
      handleError(e);
      return [new ErrorItem()];
    }
  }
}
