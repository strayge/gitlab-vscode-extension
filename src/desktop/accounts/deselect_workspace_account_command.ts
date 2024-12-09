import { WorkspaceAccountManager } from './workspace_account_manager';

export const createDeselectWorkspaceAccountCommand =
  (accountManager: WorkspaceAccountManager) => async () => {
    if (accountManager.state.type === 'no-accounts') return;
    if (accountManager.state.type === 'single-account') return;
    if (accountManager.state.type === 'multiple-available-accounts') return;

    await accountManager.selectAccount(undefined);
  };
