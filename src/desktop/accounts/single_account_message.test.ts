import * as vscode from 'vscode';
import { InMemoryMemento } from '../../../test/integration/test_infrastructure/in_memory_memento';
import { createFakePartial } from '../../common/test_utils/create_fake_partial';
import { createTokenAccount } from '../test_utils/entities';
import { UserMessage } from '../../common/user_message';
import { VS_COMMANDS } from '../../common/command_names';
import { LocalFeatureFlagService } from '../../common/feature_flags/local_feature_flag_service';
import {
  WorkspaceAccountManager,
  NO_ACCOUNTS,
  SINGLE_ACCOUNT,
  ACCOUNT_PRESELECTED,
  ACCOUNT_SELECTED,
  MULTIPLE_AVAILABLE_ACCOUNTS,
  WorkspaceAccountState,
  WorkspaceAccountStateType,
} from './workspace_account_manager';
import { SingleAccountMessage } from './single_account_message';

jest.mock('../../common/user_message');

const account1 = createTokenAccount('https://gitlab.com', 1);
const account2 = createTokenAccount('https://gitlab.com', 2);
const accounts = [account1, account2];

const workspaceStates: Record<WorkspaceAccountStateType, WorkspaceAccountState> = {
  [NO_ACCOUNTS]: { type: NO_ACCOUNTS },
  [SINGLE_ACCOUNT]: { type: SINGLE_ACCOUNT, account: account1 },
  [ACCOUNT_SELECTED]: {
    type: ACCOUNT_SELECTED,
    account: account1,
    availableAccounts: accounts,
  },
  [ACCOUNT_PRESELECTED]: {
    type: ACCOUNT_PRESELECTED,
    account: account1,
    availableAccounts: accounts,
  },
  [MULTIPLE_AVAILABLE_ACCOUNTS]: { type: MULTIPLE_AVAILABLE_ACCOUNTS, availableAccounts: accounts },
};

describe('SingleAccountMessage', () => {
  let context: vscode.ExtensionContext;
  let workspaceAccountManager: WorkspaceAccountManager;
  let workspaceChangeEmitter: vscode.EventEmitter<WorkspaceAccountState>;
  let mockUserMessage: UserMessage;
  let featureFlagService: LocalFeatureFlagService;

  beforeEach(() => {
    context = createFakePartial<vscode.ExtensionContext>({
      globalState: new InMemoryMemento(),
    });

    workspaceChangeEmitter = new vscode.EventEmitter();
    workspaceAccountManager = createFakePartial<WorkspaceAccountManager>({
      onChange: workspaceChangeEmitter.event,
      state: workspaceStates[NO_ACCOUNTS],
    });

    mockUserMessage = createFakePartial<UserMessage>({
      trigger: jest.fn(),
    });
    featureFlagService = createFakePartial<LocalFeatureFlagService>({
      isEnabled: jest.fn().mockReturnValue(true),
    });
    jest.mocked(UserMessage).mockReturnValue(mockUserMessage);
  });

  describe('UserMessage configuration', () => {
    let constructorCall: ConstructorParameters<typeof UserMessage>;

    beforeEach(() => {
      // eslint-disable-next-line no-new
      new SingleAccountMessage(context, workspaceAccountManager, featureFlagService);
      [constructorCall] = jest.mocked(UserMessage).mock.calls;
    });

    it('creates message with correct storage key and text', () => {
      expect(constructorCall[1]).toBe('2025-01-15-message-singleAccount');
      expect(constructorCall[2]).toBe(
        'We simplified the account management. Now GitLab Workflow uses a single account per workspace (window) for all GitLab features.',
      );
    });

    it('configures actions with correct titles and URLs', async () => {
      const actions = constructorCall[3];
      expect(actions).toHaveLength(2);

      // Check first action (Documentation)
      expect(actions?.[0]?.title).toBe('Documentation');
      await actions?.[0]?.callback();
      expect(vscode.commands.executeCommand).toHaveBeenCalledWith(
        VS_COMMANDS.OPEN,
        vscode.Uri.parse(
          'https://docs.gitlab.com/ee/editor_extensions/visual_studio_code/#switch-gitlab-accounts-in-vs-code',
        ),
      );

      // Check second action (Give Feedback)
      expect(actions?.[1]?.title).toBe('Give Feedback');
      await actions?.[1]?.callback();
      expect(vscode.commands.executeCommand).toHaveBeenCalledWith(
        VS_COMMANDS.OPEN,
        vscode.Uri.parse('https://gitlab.com/gitlab-org/gitlab-vscode-extension/-/issues/1782'),
      );
    });
  });

  it.each([
    ['MULTIPLE_AVAILABLE_ACCOUNTS', workspaceStates[MULTIPLE_AVAILABLE_ACCOUNTS], true],
    ['ACCOUNT_SELECTED', workspaceStates[ACCOUNT_SELECTED], true],
    ['ACCOUNT_PRESELECTED', workspaceStates[ACCOUNT_PRESELECTED], true],
    ['NO_ACCOUNTS', workspaceStates[NO_ACCOUNTS], false],
    ['SINGLE_ACCOUNT', workspaceStates[SINGLE_ACCOUNT], false],
  ])('triggers message correctly for %s state', async (_stateName, state, shouldTrigger) => {
    // eslint-disable-next-line no-new
    new SingleAccountMessage(context, workspaceAccountManager, featureFlagService);

    workspaceChangeEmitter.fire(state);
    await jest.runAllTimersAsync();

    if (shouldTrigger) {
      expect(mockUserMessage.trigger).toHaveBeenCalled();
    } else {
      expect(mockUserMessage.trigger).not.toHaveBeenCalled();
    }
  });

  it('disposes subscription when disposed', () => {
    const disposeMock = jest.fn();
    workspaceAccountManager.onChange = () => ({
      dispose: disposeMock,
    });

    const message = new SingleAccountMessage(context, workspaceAccountManager, featureFlagService);
    message.dispose();

    expect(disposeMock).toHaveBeenCalled();
  });

  it('does not trigger when FF is off', async () => {
    jest.mocked(featureFlagService.isEnabled).mockReturnValue(false);
    // eslint-disable-next-line no-new
    new SingleAccountMessage(context, workspaceAccountManager, featureFlagService);

    workspaceChangeEmitter.fire({ type: MULTIPLE_AVAILABLE_ACCOUNTS, availableAccounts: accounts });
    await jest.runAllTimersAsync();

    expect(mockUserMessage.trigger).not.toHaveBeenCalled();
  });
});
