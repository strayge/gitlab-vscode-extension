import vscode from 'vscode';
import { StatePolicy, VisibleState } from './state_policy';
import { GitLabPlatformManagerForCodeSuggestions } from '../gitlab_platform_manager_for_code_suggestions';
import { diffEmitter } from '../diff_emitter';

export const NO_ACCOUNT: VisibleState = 'code-suggestions-no-account';

export class MissingAccountPolicy implements StatePolicy {
  #subscriptions: vscode.Disposable[] = [];

  #eventEmitter = diffEmitter(new vscode.EventEmitter<boolean>());

  #manager: GitLabPlatformManagerForCodeSuggestions;

  #isMissingAccount = false;

  constructor(manager: GitLabPlatformManagerForCodeSuggestions) {
    this.#manager = manager;
    this.#manager.onPlatformChange(platform => {
      this.#isMissingAccount = !platform;
      this.#eventEmitter.fire(this.engaged);
    });
  }

  async #checkIfAccountIsMissing() {
    const platform = await this.#manager.getGitLabPlatform();
    return !platform;
  }

  async init() {
    this.#isMissingAccount = await this.#checkIfAccountIsMissing();
  }

  get engaged() {
    return this.#isMissingAccount;
  }

  get state() {
    if (this.#isMissingAccount) {
      return NO_ACCOUNT;
    }
    return undefined;
  }

  userControlled = false;

  onEngagedChange = this.#eventEmitter.event;

  dispose(): void {
    this.#subscriptions.forEach(s => s.dispose());
  }
}
