import vscode from 'vscode';
import { StatePolicy, VisibleState } from './state_policy';
import {
  AI_ASSISTED_CODE_SUGGESTIONS_MODE,
  getAiAssistedCodeSuggestionsConfiguration,
} from '../../utils/extension_configuration';
import { diffEmitter } from '../diff_emitter';

export const DISABLED_VIA_SETTINGS: VisibleState = 'code-suggestions-global-disabled-via-settings';

export class DisabledInSettingsPolicy implements StatePolicy {
  #subscriptions: vscode.Disposable[] = [];

  #eventEmitter = diffEmitter(new vscode.EventEmitter<boolean>());

  #disabledInSettings: boolean;

  constructor() {
    this.#subscriptions.push(this.#eventEmitter);

    this.#disabledInSettings = !getAiAssistedCodeSuggestionsConfiguration().enabled;
    this.#subscriptions.push(
      vscode.workspace.onDidChangeConfiguration(e => {
        if (e.affectsConfiguration(AI_ASSISTED_CODE_SUGGESTIONS_MODE)) {
          this.#disabledInSettings = !getAiAssistedCodeSuggestionsConfiguration().enabled;
          this.#eventEmitter.fire(this.#disabledInSettings);
        }
      }),
    );
  }

  get engaged() {
    return this.#disabledInSettings;
  }

  userControlled = true;

  get state() {
    if (this.#disabledInSettings) {
      return DISABLED_VIA_SETTINGS;
    }
    return undefined;
  }

  onEngagedChange = this.#eventEmitter.event;

  dispose() {
    this.#subscriptions.forEach(s => s.dispose());
  }
}
