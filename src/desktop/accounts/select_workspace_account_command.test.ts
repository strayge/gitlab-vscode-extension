import vscode from 'vscode';
import { createFakePartial } from '../../common/test_utils/create_fake_partial';
import { account } from '../../common/test_utils/entities';
import { createOAuthAccount } from '../test_utils/entities';
import {
  AccountQuickPickItem,
  createSelectWorkspaceAccountCommand,
} from './select_workspace_account_command';
import { WorkspaceAccountManager, MULTIPLE_AVAILABLE_ACCOUNTS } from './workspace_account_manager';

describe('select workspace account command', () => {
  it('selects account', async () => {
    const manager = createFakePartial<WorkspaceAccountManager>({
      state: {
        type: MULTIPLE_AVAILABLE_ACCOUNTS,
        availableAccounts: [account, createOAuthAccount()],
      },
      selectAccount: jest.fn(),
    });
    const command = createSelectWorkspaceAccountCommand(manager);
    const accountItem: AccountQuickPickItem = {
      label: account.username,
      description: account.instanceUrl,
      account,
    };
    jest.mocked(vscode.window.showQuickPick).mockResolvedValue(accountItem);
    await command();

    expect(manager.selectAccount).toHaveBeenCalledWith(account);
  });
});
