import * as vscode from 'vscode';
import { ScanState } from '../../../common/security_scans/scan_event_bus';

export class FileScanStatusItem extends vscode.TreeItem {
  #currentState: ScanState = {
    isRunning: false,
    fileNames: new Set(),
  };

  constructor(state: ScanState) {
    super('Last scan');
    this.#currentState = state;
    this.iconPath = new vscode.ThemeIcon('info');
    this.description = 'Unavailable';
  }

  updateState(newState: ScanState) {
    this.#currentState = newState;
    this.label = this.#getLabel();
    this.iconPath = this.#getIcon();
    this.description = this.#getDescription();
  }

  #getLabel() {
    return this.#currentState.isRunning ? 'Scanning' : 'Last scan';
  }

  #getIcon() {
    return this.#currentState.isRunning
      ? new vscode.ThemeIcon('loading~spin')
      : new vscode.ThemeIcon('check');
  }

  #getDescription() {
    return this.#currentState.isRunning
      ? Array.from(this.#currentState.fileNames).join(', ')
      : this.#currentState.lastScan?.fileName;
  }
}
