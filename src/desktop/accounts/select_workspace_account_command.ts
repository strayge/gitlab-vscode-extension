import vscode from 'vscode';
import { Account } from '../../common/platform/gitlab_account';
import { WorkspaceAccountManager } from './workspace_account_manager';

export interface AccountQuickPickItem extends vscode.QuickPickItem {
  account: Account;
}

const getAvailableAccounts = (accountManager: WorkspaceAccountManager): Account[] => {
  if (accountManager.state.type === 'no-accounts') return [];
  if (accountManager.state.type === 'single-account') return [accountManager.state.account];
  return accountManager.state.availableAccounts;
};

export const createSelectWorkspaceAccountCommand =
  (accountManager: WorkspaceAccountManager) => async () => {
    if (accountManager.state.type === 'no-accounts') return;
    const quickPickItems: AccountQuickPickItem[] = [
      ...getAvailableAccounts(accountManager).map(account => ({
        label: account.username,
        description: account.instanceUrl,
        account,
      })),
    ];

    const selected = await vscode.window.showQuickPick(quickPickItems, {
      placeHolder: 'Select GitLab account to use in this workspace',
      title: 'Select Workspace Account',
    });

    if (!selected) return;

    await accountManager.selectAccount(selected.account);
  };
