import { posix as path } from 'path';
import * as vscode from 'vscode';
import { VS_COMMANDS } from '../../common/command_names';
import { currentBranchRefresher } from '../current_branch_refresher';
import { getGitLabService } from '../gitlab/get_gitlab_service';
import { commentThreadRegistry } from '../review/comment_thread_registry';
import { isEmptyFileUri } from '../review/review_uri';
import { MrDiscussionFileGroupItem } from '../tree_view/items/mr_discussion_file_group_item';
import { MrItemModel } from '../tree_view/items/mr_item_model';
import { MrDiscussionRowItem } from '../tree_view/items/mr_discussion_row_item';
import { refreshCurrentBranchTree, refreshMrDiscussionViews } from '../tree_view/sidebar_refresh';

type MrDiscussionDiffItem = MrDiscussionFileGroupItem | MrDiscussionRowItem;

const ensureNativeCommentThread = async (
  item: MrDiscussionRowItem,
): Promise<vscode.CommentThread | undefined> => {
  const existingThread = commentThreadRegistry.get(item.replyId);
  if (existingThread) {
    return existingThread;
  }

  const state = await currentBranchRefresher.getOrRetrieveState();
  if (state.type !== 'branch' || state.mr?.id !== item.mr.id) {
    return undefined;
  }

  const mrItem = new MrItemModel(item.mr, state.projectInRepository);
  await mrItem.getChildren();

  return commentThreadRegistry.get(item.replyId);
};

export const openMrDiscussionDiff = async (item: MrDiscussionDiffItem): Promise<void> => {
  if (item instanceof MrDiscussionRowItem) {
    const existingThread = await ensureNativeCommentThread(item);
    if (existingThread) {
      await vscode.commands.executeCommand(VS_COMMANDS.OPEN, existingThread.uri, {
        selection: existingThread.range,
        preserveFocus: false,
      });
      return;
    }
  }

  const title = `${path.basename(item.headFileUri.path || item.baseFileUri.path)} (!${item.mr.iid})`;

  if (isEmptyFileUri(item.headFileUri) || isEmptyFileUri(item.baseFileUri)) {
    await vscode.commands.executeCommand(
      VS_COMMANDS.OPEN,
      isEmptyFileUri(item.headFileUri) ? item.baseFileUri : item.headFileUri,
    );
    return;
  }

  await vscode.commands.executeCommand(
    VS_COMMANDS.DIFF,
    item.baseFileUri,
    item.headFileUri,
    title,
  );
};

const setMrDiscussionResolved = async (item: MrDiscussionRowItem, resolved: boolean): Promise<void> => {
  const state = await currentBranchRefresher.getOrRetrieveState();
  if (state.type !== 'branch' || state.mr?.id !== item.mr.id) {
    return;
  }

  await getGitLabService(state.projectInRepository).setResolved(item.replyId, resolved);
  item.setResolved(resolved);
  refreshMrDiscussionViews();
  refreshCurrentBranchTree();
};

export const resolveMrDiscussion = async (item: MrDiscussionRowItem): Promise<void> => {
  await setMrDiscussionResolved(item, true);
};

export const unresolveMrDiscussion = async (item: MrDiscussionRowItem): Promise<void> => {
  await setMrDiscussionResolved(item, false);
};
