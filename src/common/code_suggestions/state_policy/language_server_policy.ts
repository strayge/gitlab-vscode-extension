import vscode from 'vscode';
import { BaseLanguageClient } from 'vscode-languageclient';
import {
  CODE_SUGGESTIONS,
  CHAT,
  StateCheckId,
  FeatureStateChangeNotificationType,
  FeatureStateNotificationParams,
} from '@gitlab-org/gitlab-lsp';
import { StatePolicy } from './state_policy';

export const UNSUPPORTED_LANGUAGE = 'code-suggestions-document-unsupported-language';

export class LanguageServerPolicy implements StatePolicy {
  #subscriptions: vscode.Disposable[] = [];

  #eventEmitter = new vscode.EventEmitter<boolean>();

  #client: BaseLanguageClient;

  state?: StateCheckId;

  engaged = false;

  #isChatEnabled = true;

  constructor(client: BaseLanguageClient) {
    this.#client = client;
  }

  async init() {
    this.#subscriptions.push(
      this.#client.onNotification(FeatureStateChangeNotificationType, async params => {
        const newState = LanguageServerPolicy.#getCodeSuggestionsState(params);
        const changed = newState !== this.state;
        this.state = newState;
        this.engaged = Boolean(newState);

        if (changed) {
          this.#eventEmitter.fire(this.engaged);
        }
        await this.#setChatState(params);
      }),
    );
  }

  onEngagedChange = this.#eventEmitter.event;

  dispose(): void {
    this.#subscriptions.forEach(s => s.dispose());
  }

  static #getCodeSuggestionsState(newState: FeatureStateNotificationParams) {
    const featureState = newState.find(({ featureId }) => featureId === CODE_SUGGESTIONS);

    return featureState?.engagedChecks[0]?.checkId;
  }

  async #setChatState(newState: FeatureStateNotificationParams) {
    const featureState = newState.find(({ featureId }) => featureId === CHAT);

    const isChatEnabled = !featureState?.engagedChecks[0]?.checkId;
    await vscode.commands.executeCommand(
      'setContext',
      'gitlab:chatAvailableForProject',
      isChatEnabled,
    );
  }
}
