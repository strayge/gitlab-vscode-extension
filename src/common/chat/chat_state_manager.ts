import * as vscode from 'vscode';
import { CHAT, CHAT_NO_LICENSE, DUO_DISABLED_FOR_PROJECT } from '@gitlab-org/gitlab-lsp';
import { FeatureStateManager } from '../language_server/feature_state_manager';
import { diffEmitter } from '../utils/diff_emitter';

export interface ChatState {
  userHasChatLicense: boolean;
  duoEnabledForProject: boolean;
}

export class ChatStateManager implements vscode.Disposable {
  #subscriptions: vscode.Disposable[] = [];

  #featureStateManager!: FeatureStateManager;

  #chatState: ChatState = { userHasChatLicense: false, duoEnabledForProject: false };

  #eventEmitter = diffEmitter(new vscode.EventEmitter<ChatState>());

  onChange = this.#eventEmitter.event;

  constructor(featureStateManager: FeatureStateManager) {
    this.#featureStateManager = featureStateManager;

    this.#subscriptions.push(
      this.#featureStateManager.onChange(async states => {
        const chatState = states.find(({ featureId }) => featureId === CHAT);

        const userHasChatLicense = !chatState?.engagedChecks.find(({ checkId }) => {
          return checkId === CHAT_NO_LICENSE;
        });

        const duoEnabledForProject = !chatState?.engagedChecks.find(({ checkId }) => {
          return checkId === DUO_DISABLED_FOR_PROJECT;
        });

        await vscode.commands.executeCommand(
          'setContext',
          'gitlab:chatAvailable',
          userHasChatLicense,
        );
        await vscode.commands.executeCommand(
          'setContext',
          'gitlab:chatAvailableForProject',
          duoEnabledForProject,
        );
        this.#chatState.userHasChatLicense = userHasChatLicense;
        this.#chatState.duoEnabledForProject = duoEnabledForProject;

        this.#eventEmitter.fire(this.state);
      }),
    );
  }

  get state(): ChatState {
    return this.#chatState;
  }

  dispose() {
    this.#subscriptions.forEach(s => s.dispose());
  }
}
