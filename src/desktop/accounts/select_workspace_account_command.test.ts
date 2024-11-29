import vscode from 'vscode';
import { createFakePartial } from '../../common/test_utils/create_fake_partial';
import { account } from '../../common/test_utils/entities';
import { createOAuthAccount } from '../test_utils/entities';
import {
  AccountQuickPickItem,
  createSelectWorkspaceAccountCommand,
  UNSELECT_ITEM,
} from './select_workspace_account_command';
import { WorkspaceAccountManager } from './workspace_account_manager';

describe('select workspace account command', () => {
  it('selects account', async () => {
    const manager = createFakePartial<WorkspaceAccountManager>({
      state: {
        type: 'multiple-available-accounts',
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

  it('unselects account when unselect item is chosen', async () => {
    const manager = createFakePartial<WorkspaceAccountManager>({
      state: {
        type: 'multiple-available-accounts',
        availableAccounts: [account, createOAuthAccount()],
      },
      selectAccount: jest.fn(),
    });
    const command = createSelectWorkspaceAccountCommand(manager);
    jest.mocked(vscode.window.showQuickPick).mockResolvedValue(UNSELECT_ITEM);
    await command();

    expect(manager.selectAccount).toHaveBeenCalledWith(undefined);
  });
});
