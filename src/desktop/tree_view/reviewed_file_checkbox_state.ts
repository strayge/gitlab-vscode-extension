import * as vscode from 'vscode';
import { ChangedFileItem } from './items/changed_file_item';
import { ChangedFolderItem } from './items/changed_folder_item';
import { ItemModel } from './items/item_model';

type TreeElement = ItemModel | vscode.TreeItem;

type PersistReviewedState = (item: ChangedFileItem, reviewed: boolean) => Promise<void>;

export const applyReviewedFileCheckboxStateChange = async (
  e: vscode.TreeCheckboxChangeEvent<TreeElement>,
  refreshItem: (item: vscode.TreeItem) => void,
  persistReviewedState: PersistReviewedState,
): Promise<void> => {
  const updates = new Map<ChangedFileItem, vscode.TreeItemCheckboxState>();
  const itemsToRefresh = new Set<vscode.TreeItem>();
  const allAncestorFolders = new Set<ChangedFolderItem>();

  const refreshAncestors = (fileItem: ChangedFileItem) => {
    fileItem.getParentFolders().forEach(parent => {
      allAncestorFolders.add(parent);
    });
  };

  e.items.forEach(([item, checkboxState]) => {
    if (item instanceof ChangedFileItem) {
      item.setReviewed(checkboxState === vscode.TreeItemCheckboxState.Checked);
      updates.set(item, checkboxState);
      itemsToRefresh.add(item);
      refreshAncestors(item);
      return;
    }

    if (item instanceof ChangedFolderItem) {
      item.getDescendantFileItems().forEach(fileItem => {
        fileItem.setReviewed(checkboxState === vscode.TreeItemCheckboxState.Checked);
        updates.set(fileItem, checkboxState);
        itemsToRefresh.add(fileItem);
        refreshAncestors(fileItem);
      });
      allAncestorFolders.add(item);
    }
  });

  [...allAncestorFolders]
    .sort((left, right) => left.getParentFolders().length - right.getParentFolders().length)
    .reverse()
    .forEach(folder => {
      folder.refreshCheckboxState();
      itemsToRefresh.add(folder);
    });

  itemsToRefresh.forEach(item => refreshItem(item));

  await Promise.all(
    [...updates.entries()].map(([item, checkboxState]) =>
      persistReviewedState(item, checkboxState === vscode.TreeItemCheckboxState.Checked),
    ),
  );
};
