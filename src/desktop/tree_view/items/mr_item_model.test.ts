import * as vscode from 'vscode';
import { mr, projectInRepository } from '../../test_utils/entities';
import {
  noteOnDiff,
  discussionOnDiff,
  noteOnDiffBody,
  multipleNotes,
} from '../../../../test/integration/fixtures/graphql/discussions';
import * as mrVersion from '../../../../test/integration/fixtures/rest/mr_version.json';
import { CommentingRangeProvider } from '../../review/commenting_range_provider';
import { fromReviewUri } from '../../review/review_uri';
import {
  DELETED,
   CHANGE_TYPE_QUERY_KEY,
  DISCUSSION_STATE_NONE,
  DISCUSSION_STATE_QUERY_KEY,
  DISCUSSION_STATE_UNRESOLVED,
  REVIEWED_QUERY_KEY,
} from '../../constants';
import { setSidebarViewState, SidebarViewState } from '../sidebar_view_state';
import { getGitLabService } from '../../gitlab/get_gitlab_service';
import { GitLabService } from '../../gitlab/gitlab_service';
import { createFakePartial } from '../../../common/test_utils/create_fake_partial';
import { ChangedFolderItem } from './changed_folder_item';
import { ChangedFileItem } from './changed_file_item';
import { MrItemModel } from './mr_item_model';
import { ReviewedFilesService } from '../../review/reviewed_files';
import { InMemoryMemento } from '../../../../test/integration/test_infrastructure/in_memory_memento';
import { MrApprovalSummary } from '../../gitlab/mr_approvals_service';
import { MrDiscussionSummary } from '../../gitlab/mr_discussion_summary_service';

jest.mock('../../gitlab/get_gitlab_service');

const createCommentControllerMock = vscode.comments
  .createCommentController as jest.Mock<vscode.CommentController>;

describe('MrItemModel', () => {
  let item: MrItemModel;
  let commentThread: vscode.CommentThread;
  let canUserCommentOnMr = false;
  let commentController: vscode.CommentController;
  let gitLabService: GitLabService;
  let reviewedFilesService: ReviewedFilesService;
  let approvalSummary: MrApprovalSummary | undefined;
  let discussionSummary: MrDiscussionSummary | undefined;

  const createCommentThreadMock = jest.fn();

  beforeEach(() => {
    gitLabService = createFakePartial<GitLabService>({
      getDiscussions: jest.fn().mockResolvedValue([discussionOnDiff, multipleNotes]),
      getMrDiff: jest.fn().mockResolvedValue({ diffs: [] }),
      canUserCommentOnMr: jest.fn(async () => canUserCommentOnMr),
    });
    jest.mocked(getGitLabService).mockReturnValue(gitLabService);
    reviewedFilesService = new ReviewedFilesService(new InMemoryMemento());
    approvalSummary = undefined;
    discussionSummary = undefined;
    item = new MrItemModel(
      mr,
      projectInRepository,
      reviewedFilesService,
      approvalSummary,
      discussionSummary,
    );
    commentThread = {} as vscode.CommentThread;

    commentController = createFakePartial<vscode.CommentController>({
      createCommentThread: createCommentThreadMock.mockReturnValue(commentThread),
      dispose: jest.fn(),
    });
    createCommentControllerMock.mockReturnValue(commentController);
  });

  afterEach(() => {
    createCommentControllerMock.mockReset();
    createCommentThreadMock.mockReset();
  });

  describe('MR item description', () => {
    it('uses provided avatar uri for the MR icon', () => {
      const avatarUri = vscode.Uri.file('/tmp/avatar.png');

      item = new MrItemModel(mr, projectInRepository, undefined, undefined, undefined, avatarUri);

      expect(item.getTreeItem().iconPath).toEqual(avatarUri);
    });

    it('falls back to account icon when cached avatar uri is unavailable', () => {
      item = new MrItemModel(mr, projectInRepository);

      expect(item.getTreeItem().iconPath).toEqual(new vscode.ThemeIcon('account'));
    });

    it('should show Closed status', () => {
      item = new MrItemModel({ ...mr, state: 'closed' }, projectInRepository);
      expect(item.getTreeItem().description).toBe('Closed');
    });

    it('should show Merged status', () => {
      item = new MrItemModel({ ...mr, state: 'merged' }, projectInRepository);
      expect(item.getTreeItem().description).toBe('Merged');
    });

    it('should hide other status', () => {
      expect(item.getTreeItem().description).toBeFalsy();
    });

    it('shows compact approval marker for approved current user', () => {
      item = new MrItemModel(
        mr,
        projectInRepository,
        undefined,
        { count: 3, approvedByCurrentUser: true },
      );

      expect(item.getTreeItem().label).toBe('✓3 · Issuable Title');
      expect(item.getTreeItem().description).toBeUndefined();
      expect(item.getTreeItem().tooltip).toBe('!2000 · 3 approvals · You approved');
    });

    it('shows compact approval marker for not approved current user', () => {
      item = new MrItemModel(
        mr,
        projectInRepository,
        undefined,
        { count: 3, approvedByCurrentUser: false },
      );

      expect(item.getTreeItem().label).toBe('·3 · Issuable Title');
      expect(item.getTreeItem().description).toBeUndefined();
      expect(item.getTreeItem().tooltip).toBe('!2000 · 3 approvals · You have not approved');
    });

    it('shows discussion progress in tooltip without approvals', () => {
      item = new MrItemModel(
        mr,
        projectInRepository,
        undefined,
        undefined,
        { resolvedCount: 1, totalCount: 3 },
      );

      expect(item.getTreeItem().tooltip).toBe('!2000 · 1 / 3 discussed');
    });

    it('appends discussion progress to approval tooltip', () => {
      item = new MrItemModel(
        mr,
        projectInRepository,
        undefined,
        { count: 3, approvedByCurrentUser: true },
        { resolvedCount: 1, totalCount: 3 },
      );

      expect(item.getTreeItem().tooltip).toBe('!2000 · 3 approvals · You approved · 1 / 3 discussed');
    });

    it('appends approval marker to merged status', () => {
      item = new MrItemModel(
        { ...mr, state: 'merged' },
        projectInRepository,
        undefined,
        { count: 3, approvedByCurrentUser: true },
      );

      expect(item.getTreeItem().label).toBe('✓3 · Issuable Title');
      expect(item.getTreeItem().description).toBe('Merged');
    });

    it('appends approval marker to closed status', () => {
      item = new MrItemModel(
        { ...mr, state: 'closed' },
        projectInRepository,
        undefined,
        { count: 2, approvedByCurrentUser: false },
      );

      expect(item.getTreeItem().label).toBe('·2 · Issuable Title');
      expect(item.getTreeItem().description).toBe('Closed');
    });
  });

  describe('MR item context', () => {
    it('should return return correct context when MR comes from the same project', () => {
      item = new MrItemModel(
        { ...mr, source_project_id: 1234, target_project_id: 1234 },
        projectInRepository,
      );
      expect(item.getTreeItem().contextValue).toBe(
        'web-openable;mr-item-from-same-project;mr-approval-unknown',
      );
    });

    it('should return return correct context when MR comes from a fork', () => {
      item = new MrItemModel(
        { ...mr, source_project_id: 5678, target_project_id: 1234 },
        projectInRepository,
      );
      expect(item.getTreeItem().contextValue).toBe('web-openable;mr-item-from-fork;mr-approval-unknown');
    });

    it('includes approved context when current user approved the MR', () => {
      item = new MrItemModel(mr, projectInRepository, undefined, {
        count: 1,
        approvedByCurrentUser: true,
      });

      expect(item.getTreeItem().contextValue).toBe(
        'web-openable;mr-item-from-same-project;mr-approved',
      );
    });

    it('includes not-approved context when current user has not approved the MR', () => {
      item = new MrItemModel(mr, projectInRepository, undefined, {
        count: 1,
        approvedByCurrentUser: false,
      });

      expect(item.getTreeItem().contextValue).toBe(
        'web-openable;mr-item-from-same-project;mr-not-approved',
      );
    });
  });

  it('should add comment thread to VS Code', async () => {
    await item.getChildren();
    expect(createCommentControllerMock).toBeCalledWith(
      'gitlab-mr-gitlab-org/gitlab!2000',
      'Issuable Title',
    );
    const [, range] = createCommentThreadMock.mock.calls[0];
    expect(range.start.line).toBe(47);
    expect(commentThread.comments.length).toBe(1);
    const firstComment = commentThread.comments[0];
    expect(firstComment.author.name).toBe('Tomas Vik');
    expect(firstComment.mode).toBe(vscode.CommentMode.Preview);
    expect(firstComment.body).toEqual(new vscode.MarkdownString(noteOnDiffBody));
  });

  it('should associate the thread with the correct URI', async () => {
    const discussionPosition = discussionOnDiff.notes.nodes[0].position;

    // used to determine the changeType in the comment URI
    gitLabService.getMrDiff = jest.fn().mockResolvedValue({
      diffs: [
        {
          old_path: discussionPosition.oldPath,
          new_path: '',
          a_mode: '100644',
          b_mode: '0',
          new_file: false,
          renamed_file: false,
          deleted_file: true,
          diff: '',
        },
      ],
    });

    await item.getChildren();

    const [uri] = createCommentThreadMock.mock.calls[0];
    const { mrId, projectId, repositoryRoot, commit, path, changeType } = fromReviewUri(uri);
    expect(mrId).toBe(mr.id);
    expect(projectId).toBe(mr.project_id);
    expect(repositoryRoot).toBe(projectInRepository.pointer.repository.rootFsPath);

    expect(commit).toBe(discussionPosition.diffRefs.baseSha);
    expect(path).toBe(discussionPosition.oldPath);
    expect(changeType).toBe(DELETED);
  });

  it('should return changed file items as children', async () => {
    gitLabService.getMrDiff = jest.fn().mockResolvedValue(mrVersion);
    await setSidebarViewState(SidebarViewState.ListView);
    const [, changedItem] = await item.getChildren();
    expect(changedItem.resourceUri?.path).toBe('.deleted.yml');
    expect(changedItem.resourceUri?.query).toMatch(`${CHANGE_TYPE_QUERY_KEY}=deleted`);
    expect(changedItem.resourceUri?.query).toMatch(
      `${DISCUSSION_STATE_QUERY_KEY}=${DISCUSSION_STATE_NONE}`,
    );
    expect(changedItem.resourceUri?.query).toMatch(`${REVIEWED_QUERY_KEY}=false`);
  });

  it('should return changed file items in tree view', async () => {
    gitLabService.getMrDiff = jest.fn().mockResolvedValue(mrVersion);
    await setSidebarViewState(SidebarViewState.TreeView);
    const [, folderItem, fileItem] = await item.getChildren();

    expect(folderItem).toBeInstanceOf(ChangedFolderItem);
    expect(folderItem.label).toBe('src');

    expect(fileItem).toBeInstanceOf(ChangedFileItem);
    expect(fileItem.resourceUri?.path).toBe('.deleted.yml');
    expect(fileItem.resourceUri?.query).toMatch(`${CHANGE_TYPE_QUERY_KEY}=${DELETED}`);
    expect(fileItem.resourceUri?.query).toMatch(
      `${DISCUSSION_STATE_QUERY_KEY}=${DISCUSSION_STATE_NONE}`,
    );
    expect(fileItem.resourceUri?.query).toMatch(`${REVIEWED_QUERY_KEY}=false`);
  });

  it('marks files with unresolved diff discussions', async () => {
    gitLabService.getMrDiff = jest.fn().mockResolvedValue(mrVersion);
    gitLabService.getDiscussions = jest.fn().mockResolvedValue([
      {
        ...discussionOnDiff,
        notes: {
          ...discussionOnDiff.notes,
          nodes: [
            {
              ...noteOnDiff,
              position: {
                ...noteOnDiff.position,
                filePath: 'src/test.js',
                oldPath: 'src/test.js',
                newPath: 'src/test.js',
                oldLine: 13,
                newLine: 13,
              },
            },
          ],
        },
      },
    ]);

    await setSidebarViewState(SidebarViewState.ListView);
    const changedItems = await item.getChildren();
    const changedItem = changedItems.find(
      child =>
        child instanceof ChangedFileItem &&
        child.resourceUri?.query.includes(
          `${DISCUSSION_STATE_QUERY_KEY}=${DISCUSSION_STATE_UNRESOLVED}`,
        ),
    ) as ChangedFileItem | undefined;

    expect(changedItem).toBeDefined();
  });

  it('preserves reviewed state for unchanged files', async () => {
    gitLabService.getMrDiff = jest.fn().mockResolvedValue(mrVersion);
    await reviewedFilesService.setReviewed(projectInRepository, mr, mrVersion.diffs[0], true);

    await setSidebarViewState(SidebarViewState.ListView);
    const [, changedItem] = await item.getChildren();

    expect(changedItem.resourceUri?.query).toMatch(`${REVIEWED_QUERY_KEY}=true`);
  });

  it('clears reviewed state when the same file diff changes', async () => {
    await reviewedFilesService.setReviewed(projectInRepository, mr, mrVersion.diffs[0], true);
    gitLabService.getMrDiff = jest.fn().mockResolvedValue({
      ...mrVersion,
      diffs: [{ ...mrVersion.diffs[0], diff: '@@ -1 +0,0 @@\n-removed\n' }],
    });

    await setSidebarViewState(SidebarViewState.ListView);
    const [, changedItem] = await item.getChildren();

    expect(changedItem.resourceUri?.query).toMatch(`${REVIEWED_QUERY_KEY}=false`);
  });

  it('clears reviewed state for rename-only invalidation', async () => {
    await reviewedFilesService.setReviewed(projectInRepository, mr, mrVersion.diffs[1], true);
    gitLabService.getMrDiff = jest.fn().mockResolvedValue({
      ...mrVersion,
      diffs: [{ ...mrVersion.diffs[1], new_path: 'README2.md' }],
    });

    await setSidebarViewState(SidebarViewState.ListView);
    const [, changedItem] = await item.getChildren();

    expect(changedItem.resourceUri?.query).toMatch(`${REVIEWED_QUERY_KEY}=false`);
  });

  it('should handle error when getting child items', async () => {
    gitLabService.getMrDiff = jest.fn().mockRejectedValue(new Error());
    const children = await item.getChildren();

    // returns the overview item instead of throwing
    expect(children.length).toBe(1);
  });

  describe('commenting range', () => {
    it('should not add a commenting range provider if user does not have permission to comment', async () => {
      canUserCommentOnMr = false;

      await item.getChildren();

      expect(commentController.commentingRangeProvider).toBe(undefined);
    });

    it('should add a commenting range provider if user has permission to comment', async () => {
      canUserCommentOnMr = true;

      await item.getChildren();

      expect(commentController.commentingRangeProvider).toBeInstanceOf(CommentingRangeProvider);
    });

    it('keeps the same commentController regardless how many times we call getChildren', async () => {
      await item.getChildren();

      expect(createCommentControllerMock).toHaveBeenCalledTimes(1);

      await item.getChildren();

      expect(createCommentControllerMock).toHaveBeenCalledTimes(1);
      expect(commentController.dispose).not.toHaveBeenCalled();
    });
  });
});
