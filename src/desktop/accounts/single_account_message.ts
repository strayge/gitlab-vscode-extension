import * as vscode from 'vscode';
import { UserMessage } from '../../common/user_message';
import { VS_COMMANDS } from '../../common/command_names';
import {
  FeatureFlag,
  LocalFeatureFlagService,
} from '../../common/feature_flags/local_feature_flag_service';
import { doNotAwait } from '../../common/utils/do_not_await';
import {
  WorkspaceAccountManager,
  MULTIPLE_AVAILABLE_ACCOUNTS,
  ACCOUNT_SELECTED,
  ACCOUNT_PRESELECTED,
  WorkspaceAccountState,
} from './workspace_account_manager';

export class SingleAccountMessage implements vscode.Disposable {
  static #STORAGE_KEY = '2025-01-15-message-singleAccount';

  #message: UserMessage;

  #featureFlagService: LocalFeatureFlagService;

  #subscription: vscode.Disposable;

  constructor(
    context: vscode.ExtensionContext,
    workspaceAccountManager: WorkspaceAccountManager,
    featureFlagService: LocalFeatureFlagService,
  ) {
    this.#featureFlagService = featureFlagService;
    this.#message = new UserMessage(
      context.globalState,
      SingleAccountMessage.#STORAGE_KEY,
      'We simplified the account management. Now GitLab Workflow uses a single account per workspace (window) for all GitLab features.',
      [
        {
          title: 'Documentation',
          callback: async () =>
            vscode.commands.executeCommand(
              VS_COMMANDS.OPEN,
              vscode.Uri.parse(
                'https://docs.gitlab.com/ee/editor_extensions/visual_studio_code/#switch-gitlab-accounts-in-vs-code',
              ),
            ),
        },
        {
          title: 'Give Feedback',
          callback: async () =>
            vscode.commands.executeCommand(
              VS_COMMANDS.OPEN,
              vscode.Uri.parse(
                'https://gitlab.com/gitlab-org/gitlab-vscode-extension/-/issues/1782',
              ),
            ),
        },
      ],
    );

    this.#subscription = workspaceAccountManager.onChange(async state =>
      this.#checkAndTrigger(state),
    );
    doNotAwait(this.#checkAndTrigger(workspaceAccountManager.state));
  }

  async #checkAndTrigger(state: WorkspaceAccountState) {
    if (!this.#featureFlagService.isEnabled(FeatureFlag.SingleAccount)) return;
    if (
      state.type === MULTIPLE_AVAILABLE_ACCOUNTS ||
      state.type === ACCOUNT_SELECTED ||
      state.type === ACCOUNT_PRESELECTED
    ) {
      await this.#message.trigger();
    }
  }

  dispose(): void {
    this.#subscription.dispose();
  }
}
