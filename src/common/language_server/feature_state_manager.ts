import * as vscode from 'vscode';
import { FeatureState } from '@gitlab-org/gitlab-lsp';
import { diffEmitter } from '../utils/diff_emitter';

export class FeatureStateManager {
  #eventEmitter = diffEmitter(new vscode.EventEmitter<FeatureState[]>());

  #states: FeatureState[] = [];

  onChange = this.#eventEmitter.event;

  setStates = (states: FeatureState[]) => {
    this.#states = states;
    this.#eventEmitter.fire(this.state);
  };

  get state(): FeatureState[] {
    return this.#states;
  }
}
