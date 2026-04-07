import assert from 'assert';
import * as vscode from 'vscode';
import { PROGRAMMATIC_COMMANDS } from '../../command_names';
import { GqlDiscussion, GqlTextDiffDiscussion } from '../../gitlab/graphql/get_discussions';
import { handleError } from '../../../common/errors/handle_error';
import { UserFriendlyError } from '../../../common/errors/user_friendly_error';
import { GitLabCommentThread } from '../../review/gitlab_comment_thread';
import { CommentingRangeProvider } from '../../review/commenting_range_provider';
import { commentControllerProvider } from '../../review/comment_controller_provider';
import { GqlTextDiffNote } from '../../gitlab/graphql/shared';
import { toReviewUri } from '../../review/review_uri';
import {
  commentRangeFromPosition,
  commitFromPosition,
  pathFromPosition,
} from '../../review/gql_position_parser';
import { UnsupportedVersionError } from '../../errors/unsupported_version_error';
import { getSidebarViewState, SidebarViewState } from '../sidebar_view_state';
import { ProjectInRepository } from '../../gitlab/new_project';
import { getGitLabService } from '../../gitlab/get_gitlab_service';
import { mrCache } from '../../gitlab/mr_cache';
import { log } from '../../../common/log';
import {
  MODIFIED,
  DISCUSSION_STATE_NONE,
  DISCUSSION_STATE_RESOLVED,
  DISCUSSION_STATE_UNRESOLVED,
  type DiscussionState,
} from '../../constants';
import { ReviewedFilesService, createReviewedFileId } from '../../review/reviewed_files';
import { MrApprovalSummary } from '../../gitlab/mr_approvals_service';
import { MrDiscussionSummary } from '../../gitlab/mr_discussion_summary_service';
import { findDiffWithPath } from '../../review/utils/find_diff_with_path';
import { ChangedFolderItem, FolderTreeItem } from './changed_folder_item';
import { ItemModel } from './item_model';
import { ChangedFileItem, DiscussionStateFn, getChangeType } from './changed_file_item';

const isTextDiffDiscussion = (discussion: GqlDiscussion): discussion is GqlTextDiffDiscussion => {
  const firstNote = discussion.notes.nodes[0];
  return firstNote?.position?.positionType === 'text';
};

const firstNoteFrom = (discussion: GqlTextDiffDiscussion): GqlTextDiffNote => {
  const note = discussion.notes.nodes[0];
  assert(note, 'discussion should contain at least one note');
  return note;
};

const normalizeDiscussionPath = (path: string): string => path.replace(/^\/+/, '');

const discussionStateFrom = (discussion: GqlTextDiffDiscussion): DiscussionState =>
  discussion.resolvable && !discussion.resolved
    ? DISCUSSION_STATE_UNRESOLVED
    : DISCUSSION_STATE_RESOLVED;

const nameForStatus = {
  opened: '',
  closed: 'Closed',
  merged: 'Merged',
};

const formatApprovalMarker = (
  approvalSummary: MrApprovalSummary,
): string => {
  return `${approvalSummary.approvedByCurrentUser ? '✓' : '·'}${approvalSummary.count}`;
};

const formatDescription = (state: RestMr['state']): string | undefined => nameForStatus[state] || undefined;

const formatLabel = (title: string, approvalSummary?: MrApprovalSummary): string => {
  if (!approvalSummary) return title;
  return `${formatApprovalMarker(approvalSummary)} · ${title}`;
};

const formatTooltip = (
  iid: number,
  approvalSummary?: MrApprovalSummary,
  discussionSummary?: MrDiscussionSummary,
): string | undefined => {
  const iidText = `!${iid}`;
  const approvalsText = approvalSummary
    ? `${approvalSummary.count} approval${approvalSummary.count === 1 ? '' : 's'}`
    : undefined;
  let approvalStatusText: string | undefined;
  if (approvalSummary) {
    approvalStatusText = approvalSummary.approvedByCurrentUser
      ? 'You approved'
      : 'You have not approved';
  }
  const discussionText = discussionSummary
    ? `${discussionSummary.resolvedCount} / ${discussionSummary.totalCount} discussed`
    : undefined;

  return [iidText, approvalsText, approvalStatusText, discussionText].filter(Boolean).join(' · ');
};

const approvalContext = (approvalSummary?: MrApprovalSummary): string => {
  if (!approvalSummary) return 'approval-unknown';
  return approvalSummary.approvedByCurrentUser ? 'approved' : 'not-approved';
};

const uriForDiscussion = (
  rootFsPath: string,
  mr: RestMr,
  discussion: GqlTextDiffDiscussion,
  mrVersion: RestMrVersion,
): vscode.Uri => {
  const { position } = firstNoteFrom(discussion);
  const path = pathFromPosition(position);
  const file = findDiffWithPath(mrVersion.diffs, path);

  let changeType;
  if (file) {
    changeType = getChangeType(file);
  } else {
    log.warn(
      `Comment thread cannot be associated with any MR files.\nThread: ${JSON.stringify(
        discussion,
        undefined,
        2,
      )}`,
    );
    // TODO: Ideally, we wouldn't add this comment to VS Code at all, but that would require more serious refactoring
    changeType = MODIFIED;
  }

  return toReviewUri({
    path,
    commit: commitFromPosition(position),
    exists: true,
    repositoryRoot: rootFsPath,
    projectId: mr.project_id,
    mrId: mr.id,
    changeType,
  });
};

const createGitLabCommentThread = (
  vsThread: vscode.CommentThread,
  discussion: GqlTextDiffDiscussion,
  gitlabService: ReturnType<typeof getGitLabService>,
  mr: RestMr,
): GitLabCommentThread => new GitLabCommentThread(vsThread, discussion, gitlabService, mr);

export class MrItemModel extends ItemModel {
  #discussionStatesByPath?: Map<string, DiscussionState>;

  #children?: vscode.TreeItem[];

  readonly #avatarUri?: vscode.Uri;

  readonly mr: RestMr;

  readonly projectInRepository: ProjectInRepository;

  readonly #reviewedFilesService?: ReviewedFilesService;

  readonly #approvalSummary?: MrApprovalSummary;

  readonly #discussionSummary?: MrDiscussionSummary;

  constructor(
    mr: RestMr,
    projectInRepository: ProjectInRepository,
    reviewedFilesService?: ReviewedFilesService,
    approvalSummary?: MrApprovalSummary,
    discussionSummary?: MrDiscussionSummary,
    avatarUri?: vscode.Uri,
  ) {
    super();
    this.mr = mr;
    this.projectInRepository = projectInRepository;
    this.#reviewedFilesService = reviewedFilesService;
    this.#approvalSummary = approvalSummary;
    this.#discussionSummary = discussionSummary;
    this.#avatarUri = avatarUri;
  }

  getTreeItem(): vscode.TreeItem {
    const { iid, title, state } = this.mr;
    const item = new vscode.TreeItem(
      formatLabel(title, this.#approvalSummary),
      vscode.TreeItemCollapsibleState.Collapsed,
    );
    item.iconPath = this.#avatarUri ?? new vscode.ThemeIcon('account');
    item.description = formatDescription(state);
    item.tooltip = formatTooltip(iid, this.#approvalSummary, this.#discussionSummary);
    item.contextValue = `web-openable;mr-item-from-${this.isFromFork ? 'fork' : 'same-project'};mr-${approvalContext(this.#approvalSummary)}`;
    return item;
  }

  get #overviewItem() {
    const result = new vscode.TreeItem('Overview');
    result.iconPath = new vscode.ThemeIcon('note');
    result.command = {
      command: PROGRAMMATIC_COMMANDS.SHOW_RICH_CONTENT,
      arguments: [this.mr, this.projectInRepository.pointer.repository.rootFsPath],
      title: 'Show MR Overview',
    };
    return result;
  }

  async #getMrDiscussions(): Promise<GqlTextDiffDiscussion[]> {
    try {
      const discussions = await getGitLabService(this.projectInRepository).getDiscussions({
        issuable: this.mr,
      });
      return discussions.filter(isTextDiffDiscussion);
    } catch (e) {
      const error =
        e instanceof UnsupportedVersionError
          ? e
          : new UserFriendlyError(
              `The extension failed to preload discussions on the MR diff. It's possible that you've encountered
            [this existing issue](https://gitlab.com/gitlab-org/gitlab/-/issues/298827).`,
              e,
            );
      handleError(error);
    }
    return [];
  }

  async getChildren(): Promise<vscode.TreeItem[]> {
    if (this.#children) {
      return this.#children;
    }

    try {
      const { mrVersion } = await mrCache.reloadMr(this.mr, this.projectInRepository);
      const treeIdPrefix = `mr-changes:${this.projectInRepository.pointer.repository.rootFsPath}:${this.mr.project_id}:${this.mr.id}`;
      const reviewedFilesState = this.#reviewedFilesService
        ? await this.#reviewedFilesService.syncWithDiffs(
            this.projectInRepository,
            this.mr,
            mrVersion.diffs,
          )
        : undefined;

      // don't initialize comments twice
      if (!this.#discussionStatesByPath) {
        const discussions = await this.#getMrDiscussions();
        await this.#addAllCommentsToVsCode(mrVersion, discussions);

        this.#discussionStatesByPath = new Map();
        discussions.forEach(discussion => {
          const discussionPath = normalizeDiscussionPath(
            uriForDiscussion(
              this.projectInRepository.pointer.repository.rootFsPath,
              this.mr,
              discussion,
              mrVersion,
            ).path,
          );
          const currentState = this.#discussionStatesByPath?.get(discussionPath);
          const nextState = discussionStateFrom(discussion);

          this.#discussionStatesByPath?.set(
            discussionPath,
            currentState === DISCUSSION_STATE_UNRESOLVED ? currentState : nextState,
          );
        });
      }

          const discussionStateFn: DiscussionStateFn = uri =>
        this.#discussionStatesByPath?.get(normalizeDiscussionPath(uri.path)) ??
        DISCUSSION_STATE_NONE;

      const createChangedFiles = (shownInList: boolean): FolderTreeItem[] =>
        mrVersion.diffs.map(diff => ({
          path: diff.new_path || diff.old_path,
          item: new ChangedFileItem(
            this.mr,
            mrVersion as RestMrVersion,
            diff,
            this.projectInRepository.pointer.repository.rootFsPath,
            discussionStateFn,
            shownInList,
            reviewedFilesState?.files[createReviewedFileId(diff)]?.reviewed ?? false,
            this.projectInRepository,
            treeIdPrefix,
            this,
          ),
        }));

      const changedFiles =
        getSidebarViewState() === SidebarViewState.TreeView
          ? new ChangedFolderItem('', createChangedFiles(false)).getChildren()
          : createChangedFiles(true).map(file => file.item);

      this.#children = [this.#overviewItem, ...changedFiles];
      return this.#children;
    } catch (e) {
      handleError(new UserFriendlyError('Failed to fetch details of the MR', e));
      return [this.#overviewItem];
    }
  }

  invalidateChildren(): void {
    this.#children = undefined;
    this.#discussionStatesByPath = undefined;
  }

  async #addAllCommentsToVsCode(
    mrVersion: RestMrVersion,
    discussions: GqlTextDiffDiscussion[],
  ): Promise<void> {
    const gitlabService = getGitLabService(this.projectInRepository);
    const userCanComment = await gitlabService.canUserCommentOnMr(this.mr);

    const commentController = commentControllerProvider.borrowCommentController(
      this.mr.references.full,
      this.mr.title,
      userCanComment ? new CommentingRangeProvider(this.mr, mrVersion) : undefined,
    );
    this.setDisposableChildren([commentController]);

    discussions.forEach(discussion => {
      const { position } = firstNoteFrom(discussion);
      const vsThread = commentController.createCommentThread(
        uriForDiscussion(
          this.projectInRepository.pointer.repository.rootFsPath,
          this.mr,
          discussion,
          mrVersion,
        ),
        commentRangeFromPosition(position),
        // the comments need to know about the thread, so we first
        // create empty thread to be able to create comments
        [],
      );
      createGitLabCommentThread(
        vsThread,
        discussion,
        getGitLabService(this.projectInRepository),
        this.mr,
      );
    });
  }

  get isFromFork(): boolean {
    return this.mr.target_project_id !== this.mr.source_project_id;
  }
}
