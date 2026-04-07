import * as vscode from 'vscode';
import { MrItemModel } from '../tree_view/items/mr_item_model';
import { IssueItem } from '../tree_view/items/issue_item';
import { JobItemModel } from '../tree_view/items/job_item_model';
import { PipelineItemModel } from '../tree_view/items/pipeline_item_model';
import { MrDiscussionRowItem } from '../tree_view/items/mr_discussion_row_item';
import { ChangedFileItem } from '../tree_view/items/changed_file_item';
import { ChangedFolderItem } from '../tree_view/items/changed_folder_item';
import { openUrl } from './openers';

type WebUrlOpenable =
  | IssueItem
  | MrItemModel
  | JobItemModel
  | PipelineItemModel
  | MrDiscussionRowItem
  | ChangedFileItem
  | ChangedFolderItem;

const getMrChangesUrl = (item: ChangedFileItem): string => {
  const url = new URL(`${item.mr.web_url}/diffs`);
  url.searchParams.set('file', item.file.file_hash ?? item.file.new_path);
  return url.toString();
};

const getRepoPath = (item: ChangedFileItem | ChangedFolderItem): string => item.resourceUri?.path ?? '';

const getWebUrl = (item: WebUrlOpenable): string => {
  switch (true) {
    case item instanceof IssueItem:
      return item.issue.web_url;
    case item instanceof MrItemModel:
      return item.mr.web_url;
    case item instanceof JobItemModel:
      return item.job.target_url ?? item.job.web_url ?? '';
    case item instanceof PipelineItemModel:
      return item.pipeline.web_url;
    case item instanceof MrDiscussionRowItem:
      return item.discussionWebUrl;
    case item instanceof ChangedFileItem:
      return getMrChangesUrl(item);
    case item instanceof ChangedFolderItem:
      return getRepoPath(item);
    default:
      throw new Error('Invalid item type');
  }
};

/**
 * Command will open corresponding Issue/MR in browser
 */
export const openInGitLab = async (item: WebUrlOpenable): Promise<void> => {
  if (item instanceof ChangedFolderItem) {
    await vscode.env.clipboard.writeText(getRepoPath(item));
    return;
  }

  await openUrl(getWebUrl(item));
};

/**
 * Command will copy corresponding Issue/MR url to clipboard
 */
export const copyLinkToClipboard = async (item: WebUrlOpenable): Promise<void> => {
  await vscode.env.clipboard.writeText(getWebUrl(item));
};
