import * as vscode from 'vscode';
import { CHAT, CHAT_NO_LICENSE, DUO_DISABLED_FOR_PROJECT } from '@gitlab-org/gitlab-lsp';
import { FeatureStateManager } from '../language_server/feature_state_manager';

export class ChatStateManager implements vscode.Disposable {
  #subscriptions: vscode.Disposable[] = [];

  #featureStateManager!: FeatureStateManager;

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
      }),
    );
  }

  dispose() {
    this.#subscriptions.forEach(s => s.dispose());
  }
}
