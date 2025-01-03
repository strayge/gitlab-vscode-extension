import * as vscode from 'vscode';
import { truncate } from 'lodash';
import { log } from '../../common/log';
import { createStatusBarItem } from '../../common/utils/status_bar_item';
import { getExtensionConfiguration } from '../../common/utils/extension_configuration';
import { USER_COMMANDS } from '../command_names';
import { WorkspaceAccountManager, WorkspaceAccountState } from './workspace_account_manager';

const truncateUsername = (str: string) => truncate(str, { length: 7 });

const hostOnly = (url: string) => vscode.Uri.parse(url)?.authority ?? '';

export class AccountStatusBarItem {
  #codeSuggestionsStatusBarItem?: vscode.StatusBarItem;

  #codeSuggestionsStateSubscription?: vscode.Disposable;

  #enabled = false;

  #manager: WorkspaceAccountManager;

  constructor(manager: WorkspaceAccountManager) {
    this.#manager = manager;
    this.#codeSuggestionsStatusBarItem = createCodeSuggestionStatusBarItem();

    // Initial state
    this.#enabled = getExtensionConfiguration().featureFlags.singleAccount ?? false;
    this.#setEnabled(this.#enabled);

    // Listen for configuration changes
    vscode.workspace.onDidChangeConfiguration(() => {
      const newEnabled = getExtensionConfiguration().featureFlags.singleAccount ?? false;
      if (newEnabled !== this.#enabled) {
        this.#setEnabled(newEnabled);
      }
    });
  }

  #setEnabled(enabled: boolean) {
    this.#enabled = enabled;
    if (enabled) {
      this.#codeSuggestionsStatusBarItem?.show();
      // Reattach the subscription if needed
      if (!this.#codeSuggestionsStateSubscription) {
        this.#codeSuggestionsStateSubscription = this.#manager.onChange(e =>
          this.updateCodeSuggestionsItem(e),
        );
      }
      this.updateCodeSuggestionsItem(this.#manager.state);
    } else {
      this.#codeSuggestionsStatusBarItem?.hide();
      this.#codeSuggestionsStateSubscription?.dispose();
      this.#codeSuggestionsStateSubscription = undefined;
    }
  }

  updateCodeSuggestionsItem(state: WorkspaceAccountState) {
    if (!this.#enabled || !this.#codeSuggestionsStatusBarItem) return;

    switch (state.type) {
      case 'no-accounts':
        this.#codeSuggestionsStatusBarItem.text = `$(close) No GitLab Account`;
        this.#codeSuggestionsStatusBarItem.tooltip = 'Click to authenticate';
        this.#codeSuggestionsStatusBarItem.command = 'gl.authenticate';
        break;

      case 'single-account':
        this.#codeSuggestionsStatusBarItem.show();
        this.#codeSuggestionsStatusBarItem.text = `$(gitlab-logo) ${truncateUsername(state.account.username)}`;
        this.#codeSuggestionsStatusBarItem.tooltip = `Active account: ${state.account.username} (${hostOnly(state.account.instanceUrl)})`;
        this.#codeSuggestionsStatusBarItem.command = USER_COMMANDS.SELECT_WORKSPACE_ACCOUNT;
        break;

      case 'account-selected':
        this.#codeSuggestionsStatusBarItem.show();
        this.#codeSuggestionsStatusBarItem.text = `$(gitlab-logo) ${truncateUsername(state.account.username)}`;
        this.#codeSuggestionsStatusBarItem.tooltip = `Active account: ${state.account.username} (${hostOnly(state.account.instanceUrl)}). Click to change.`;
        this.#codeSuggestionsStatusBarItem.command = USER_COMMANDS.SELECT_WORKSPACE_ACCOUNT;
        break;

      case 'account-preselected':
        this.#codeSuggestionsStatusBarItem.show();
        this.#codeSuggestionsStatusBarItem.text = `$(gitlab-logo) ${truncateUsername(state.account.username)}`;
        this.#codeSuggestionsStatusBarItem.tooltip = `Preselected account: ${state.account.username} (${hostOnly(state.account.instanceUrl)}). Click to change.`;
        this.#codeSuggestionsStatusBarItem.command = USER_COMMANDS.SELECT_WORKSPACE_ACCOUNT;
        break;

      case 'multiple-available-accounts':
        this.#codeSuggestionsStatusBarItem.show();
        this.#codeSuggestionsStatusBarItem.text = `$(question) Multiple GitLab Accounts`;
        this.#codeSuggestionsStatusBarItem.tooltip = 'Click to select the account to use';
        this.#codeSuggestionsStatusBarItem.command = USER_COMMANDS.SELECT_WORKSPACE_ACCOUNT;
        break;
      default:
        this.#codeSuggestionsStatusBarItem.hide();
        log.error(`Unexpected workspace account state ${JSON.stringify(state)}`);
    }
  }

  dispose(): void {
    this.#codeSuggestionsStateSubscription?.dispose();
    this.#codeSuggestionsStatusBarItem?.dispose();
  }
}

function createCodeSuggestionStatusBarItem() {
  return createStatusBarItem({
    priority: Number.MAX_VALUE,
    id: 'gl.status.account',
    name: 'Git',
    initialText: '$(loading) initializing',
    alignment: vscode.StatusBarAlignment.Right,
  });
}
