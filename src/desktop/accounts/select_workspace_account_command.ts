import vscode from 'vscode';
import { Account } from '../../common/platform/gitlab_account';
import { WorkspaceAccountManager } from './workspace_account_manager';

export interface AccountQuickPickItem extends vscode.QuickPickItem {
  account: Account | undefined;
}

export const UNSELECT_ITEM: AccountQuickPickItem = {
  label: 'Unselect active account',
  description: 'Remove workspace-specific account selection',
  account: undefined,
};

export const createSelectWorkspaceAccountCommand = (wam: WorkspaceAccountManager) => async () => {
  if (wam.state.type === 'single-account' || wam.state.type === 'no-accounts') return;
  const accounts = wam.state.availableAccounts;
  const quickPickItems: AccountQuickPickItem[] = [
    ...accounts.map(account => ({
      label: account.username,
      description: account.instanceUrl,
      account,
    })),
    UNSELECT_ITEM,
  ];

  const selected = await vscode.window.showQuickPick(quickPickItems, {
    placeHolder: 'Select GitLab account to use in this workspace',
    title: 'Select Workspace Account',
  });

  if (!selected) return;

  await wam.selectAccount(selected.account);
};
