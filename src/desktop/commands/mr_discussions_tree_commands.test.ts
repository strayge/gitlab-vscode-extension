import * as vscode from 'vscode';
import { VS_COMMANDS } from '../../common/command_names';
import { discussionOnDiff } from '../../../test/integration/fixtures/graphql/discussions';
import { toReviewUri } from '../review/review_uri';
import { currentBranchRefresher } from '../current_branch_refresher';
import { getGitLabService } from '../gitlab/get_gitlab_service';
import { commentThreadRegistry } from '../review/comment_thread_registry';
import { mr, projectInRepository } from '../test_utils/entities';
import { MrDiscussionFileGroupItem } from '../tree_view/items/mr_discussion_file_group_item';
import { MrItemModel } from '../tree_view/items/mr_item_model';
import { MrDiscussionRowItem } from '../tree_view/items/mr_discussion_row_item';
import { createFakePartial } from '../../common/test_utils/create_fake_partial';
import { GitLabService } from '../gitlab/gitlab_service';
import { refreshCurrentBranchTree, refreshMrDiscussionViews } from '../tree_view/sidebar_refresh';
import {
  openMrDiscussionDiff,
  resolveMrDiscussion,
  unresolveMrDiscussion,
} from './mr_discussions_tree_commands';

jest.mock('../current_branch_refresher');
jest.mock('../gitlab/get_gitlab_service');
jest.mock('../review/comment_thread_registry');
jest.mock('../tree_view/items/mr_item_model');
jest.mock('../tree_view/sidebar_refresh');

const baseFileUri = toReviewUri({
  repositoryRoot: '/',
  projectId: mr.project_id,
  mrId: mr.id,
  path: 'old_file.js',
  exists: true,
  commit: 'base',
  changeType: 'modified',
});

const headFileUri = toReviewUri({
  repositoryRoot: '/',
  projectId: mr.project_id,
  mrId: mr.id,
  path: 'new_file.js',
  exists: true,
  commit: 'head',
  changeType: 'modified',
});

describe('MR discussions tree commands', () => {
  beforeEach(() => {
    jest.mocked(commentThreadRegistry.get).mockReset();
    jest.mocked(currentBranchRefresher.getOrRetrieveState).mockResolvedValue({
      type: 'branch',
      mr,
      pipeline: undefined,
      jobs: [],
      issues: [],
      projectInRepository,
      userInitiated: false,
    });
    jest.mocked(getGitLabService).mockReturnValue(
      createFakePartial<GitLabService>({
        setResolved: jest.fn().mockResolvedValue(undefined),
      }),
    );
  });

  it('opens diff for discussion row items', async () => {
    const item = new MrDiscussionRowItem(
      mr,
      'new_file.js',
      discussionOnDiff as never,
      baseFileUri,
      headFileUri,
    );

    await openMrDiscussionDiff(item);

    expect(vscode.commands.executeCommand).toHaveBeenCalledWith(
      VS_COMMANDS.DIFF,
      baseFileUri,
      headFileUri,
      'new_file.js (!2000)',
    );
  });

  it('reveals an existing native comment thread for discussion row items', async () => {
    const item = new MrDiscussionRowItem(
      mr,
      'new_file.js',
      discussionOnDiff as never,
      baseFileUri,
      headFileUri,
    );
    const existingThread = {
      uri: headFileUri,
      range: new vscode.Range(5, 0, 5, 0),
    } as vscode.CommentThread;
    jest.mocked(commentThreadRegistry.get).mockReturnValue(existingThread);

    await openMrDiscussionDiff(item);

    expect(vscode.commands.executeCommand).toHaveBeenNthCalledWith(
      1,
      VS_COMMANDS.OPEN,
      headFileUri,
      { selection: existingThread.range, preserveFocus: false },
    );
  });

  it('materializes native threads before revealing a discussion row when needed', async () => {
    const item = new MrDiscussionRowItem(
      mr,
      'new_file.js',
      discussionOnDiff as never,
      baseFileUri,
      headFileUri,
    );
    const getThread = jest
      .mocked(commentThreadRegistry.get)
      .mockReturnValueOnce(undefined)
      .mockReturnValueOnce({
        uri: headFileUri,
        range: new vscode.Range(5, 0, 5, 0),
      } as vscode.CommentThread);
    const getChildren = jest.fn().mockResolvedValue([]);
    jest.mocked(MrItemModel).mockImplementation(
      () =>
        ({
          getChildren,
        }) as unknown as MrItemModel,
    );

    await openMrDiscussionDiff(item);

    expect(getChildren).toHaveBeenCalled();
    expect(getThread).toHaveBeenCalledTimes(2);
    expect(vscode.commands.executeCommand).toHaveBeenCalledWith(VS_COMMANDS.OPEN, headFileUri, {
      selection: new vscode.Range(5, 0, 5, 0),
      preserveFocus: false,
    });
  });

  it('opens diff for discussion file group items', async () => {
    const item = new MrDiscussionFileGroupItem(
      mr,
      'new_file.js',
      [],
      vscode.TreeItemCollapsibleState.Expanded,
      baseFileUri,
      headFileUri,
      vscode.Uri.file('/workspace/new_file.js'),
    );

    await openMrDiscussionDiff(item);

    expect(vscode.commands.executeCommand).toHaveBeenCalledWith(
      VS_COMMANDS.DIFF,
      baseFileUri,
      headFileUri,
      'new_file.js (!2000)',
    );
  });

  it('resolves using current branch state and refreshes GitLab comments', async () => {
    const item = new MrDiscussionRowItem(
      mr,
      'new_file.js',
      discussionOnDiff as never,
      baseFileUri,
      headFileUri,
    );

    await resolveMrDiscussion(item);

    expect(getGitLabService(projectInRepository).setResolved).toHaveBeenCalledWith(item.replyId, true);
    expect(refreshMrDiscussionViews).toHaveBeenCalled();
    expect(refreshCurrentBranchTree).toHaveBeenCalled();
    expect(item.getTreeItem().contextValue).toBe('mr-discussion-row;mr-discussion-resolved');
  });

  it('unresolves using current branch state and refreshes GitLab comments', async () => {
    const item = new MrDiscussionRowItem(
      mr,
      'new_file.js',
      discussionOnDiff as never,
      baseFileUri,
      headFileUri,
    );

    item.setResolved(true);

    await unresolveMrDiscussion(item);

    expect(getGitLabService(projectInRepository).setResolved).toHaveBeenCalledWith(item.replyId, false);
    expect(refreshMrDiscussionViews).toHaveBeenCalled();
    expect(refreshCurrentBranchTree).toHaveBeenCalled();
    expect(item.getTreeItem().contextValue).toBe('mr-discussion-row;mr-discussion-unresolved');
  });

  it('does nothing when current branch state is for a different MR', async () => {
    jest.mocked(currentBranchRefresher.getOrRetrieveState).mockResolvedValue({
      type: 'branch',
      mr: { ...mr, id: mr.id + 1 },
      pipeline: undefined,
      jobs: [],
      issues: [],
      projectInRepository,
      userInitiated: false,
    });
    const item = new MrDiscussionRowItem(
      mr,
      'new_file.js',
      discussionOnDiff as never,
      baseFileUri,
      headFileUri,
    );

    await resolveMrDiscussion(item);

    expect(getGitLabService(projectInRepository).setResolved).not.toHaveBeenCalled();
    expect(refreshMrDiscussionViews).not.toHaveBeenCalled();
    expect(refreshCurrentBranchTree).not.toHaveBeenCalled();
  });
});
