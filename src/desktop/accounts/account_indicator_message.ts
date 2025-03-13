import * as vscode from 'vscode';
import { UserMessage } from '../../common/user_message';
import { doNotAwait } from '../../common/utils/do_not_await';
import { USER_COMMANDS } from '../command_names';
import {
  WorkspaceAccountManager,
  SINGLE_ACCOUNT,
  WorkspaceAccountState,
} from './workspace_account_manager';

export class AccountIndicatorMessage implements vscode.Disposable {
  static #STORAGE_KEY = '2025-03-10-message-singleAccount';

  #message: UserMessage;

  #subscription: vscode.Disposable;

  constructor(context: vscode.ExtensionContext, workspaceAccountManager: WorkspaceAccountManager) {
    this.#message = new UserMessage(
      context.globalState,
      AccountIndicatorMessage.#STORAGE_KEY,
      'When only one GitLab account is authenticated, the GitLab account indicator is hidden. To show it again, add another GitLab account with the `GitLab: Authenticate` command',
      [
        {
          title: 'GitLab: Authenticate',
          callback: async () => vscode.commands.executeCommand(USER_COMMANDS.AUTHENTICATE),
        },
      ],
    );

    this.#subscription = workspaceAccountManager.onChange(async state =>
      this.#checkAndTrigger(state),
    );
    doNotAwait(this.#checkAndTrigger(workspaceAccountManager.state));
  }

  async #checkAndTrigger(state: WorkspaceAccountState) {
    // Don't trigger this note after mid-April 2025
    if (new Date() > new Date('2025-04-15')) return;
    if (state.type === SINGLE_ACCOUNT) {
      await this.#message.trigger();
    }
  }

  dispose(): void {
    this.#subscription.dispose();
  }
}
