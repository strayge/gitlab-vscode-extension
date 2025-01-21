import * as vscode from 'vscode';
import { ExtensionStateProvider, StateKey } from './extension_state_service';

export interface VersionDetails {
  vscodeAppName: string;
  vscodeVersion: string;
  extensionVersion: string;
}

export const VersionDetailsStateKey = 'VersionDetailsState' as StateKey<VersionDetails>;

export class VersionStateProvider implements ExtensionStateProvider<VersionDetails> {
  #eventEmitter = new vscode.EventEmitter<VersionDetails>();

  onChange = this.#eventEmitter.event;

  #state: VersionDetails;

  constructor(workflowVersion: string) {
    this.#state = {
      vscodeAppName: vscode.env.appName,
      vscodeVersion: vscode.version,
      extensionVersion: workflowVersion,
    };
  }

  get state(): VersionDetails {
    return this.#state;
  }
}
