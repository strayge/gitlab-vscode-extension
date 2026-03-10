import type * as vscode from 'vscode';
import { currentBranchRefresher } from '../current_branch_refresher';
import { ItemModel } from './items/item_model';

export interface RefreshableTreeDataProvider
  extends vscode.TreeDataProvider<ItemModel | vscode.TreeItem> {
  refresh(): void;
}

let issuableDataProvider: RefreshableTreeDataProvider | undefined;

export const setIssuableDataProvider = (provider: RefreshableTreeDataProvider): void => {
  issuableDataProvider = provider;
};

export const refreshSidebarTrees = async (): Promise<void> => {
  issuableDataProvider?.refresh();
  await currentBranchRefresher.refresh(true);
};
