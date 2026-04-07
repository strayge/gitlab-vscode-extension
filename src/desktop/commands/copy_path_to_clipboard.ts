import * as vscode from 'vscode';
import { ChangedFileItem } from '../tree_view/items/changed_file_item';
import { ChangedFolderItem } from '../tree_view/items/changed_folder_item';

type RepoPathItem = ChangedFileItem | ChangedFolderItem;

const getRepoRelativePath = (item: RepoPathItem): string => item.resourceUri?.path ?? '';

export const copyPathToClipboard = async (item: RepoPathItem): Promise<void> => {
  await vscode.env.clipboard.writeText(getRepoRelativePath(item));
};
