import type * as vscode from 'vscode';
import { currentBranchRefresher } from '../current_branch_refresher';
import { ItemModel } from './items/item_model';

export interface RefreshableTreeDataProvider
  extends vscode.TreeDataProvider<ItemModel | vscode.TreeItem> {
  refresh(): void;
  onDidChangeCheckboxState?(
    e: vscode.TreeCheckboxChangeEvent<ItemModel | vscode.TreeItem>,
  ): Promise<void>;
}

let issuableDataProvider: RefreshableTreeDataProvider | undefined;
let mrDiscussionsDataProvider: RefreshableTreeDataProvider | undefined;
let currentBranchDataProvider: RefreshableTreeDataProvider | undefined;

export const setIssuableDataProvider = (provider: RefreshableTreeDataProvider): void => {
  issuableDataProvider = provider;
};

export const setCurrentBranchDataProvider = (provider: RefreshableTreeDataProvider): void => {
  currentBranchDataProvider = provider;
};

export const setMrDiscussionsDataProvider = (provider: RefreshableTreeDataProvider): void => {
  mrDiscussionsDataProvider = provider;
};

export const refreshSidebarTrees = async (): Promise<void> => {
  issuableDataProvider?.refresh();
  mrDiscussionsDataProvider?.refresh();
  await currentBranchRefresher.refresh(true);
};

export const refreshMrDiscussionViews = (): void => {
  mrDiscussionsDataProvider?.refresh();
};

export const refreshCurrentBranchTree = (): void => {
  currentBranchDataProvider?.refresh();
};
