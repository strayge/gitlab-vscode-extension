import * as vscode from 'vscode';

export type MrDiscussionsGrouping = 'file' | 'flat';
export type MrDiscussionsSort = 'line' | 'updated';

export interface MrDiscussionsViewOptions {
  grouping: MrDiscussionsGrouping;
  sort: MrDiscussionsSort;
  showResolved: boolean;
}

const defaultOptions: MrDiscussionsViewOptions = {
  grouping: 'file',
  sort: 'line',
  showResolved: true,
};

const VIEW_OPTIONS_STORAGE_KEY = 'gitlab.mrDiscussions.viewOptions';

export class MrDiscussionsViewOptionsStore {
  #options: MrDiscussionsViewOptions;

  readonly #workspaceState: vscode.Memento;

  #eventEmitter = new vscode.EventEmitter<MrDiscussionsViewOptions>();

  readonly onDidChange = this.#eventEmitter.event;

  constructor(workspaceState: vscode.Memento) {
    this.#workspaceState = workspaceState;
    this.#options = {
      ...defaultOptions,
      ...(workspaceState.get<Partial<MrDiscussionsViewOptions>>(VIEW_OPTIONS_STORAGE_KEY) ?? {}),
    };
  }

  get value(): MrDiscussionsViewOptions {
    return this.#options;
  }

  toggleGrouping(): MrDiscussionsViewOptions {
    return this.#update({ grouping: this.#options.grouping === 'file' ? 'flat' : 'file' });
  }

  toggleSort(): MrDiscussionsViewOptions {
    return this.#update({ sort: this.#options.sort === 'line' ? 'updated' : 'line' });
  }

  toggleShowResolved(): MrDiscussionsViewOptions {
    return this.#update({ showResolved: !this.#options.showResolved });
  }

  #update(update: Partial<MrDiscussionsViewOptions>): MrDiscussionsViewOptions {
    this.#options = { ...this.#options, ...update };
    void this.#workspaceState.update(VIEW_OPTIONS_STORAGE_KEY, this.#options);
    this.#eventEmitter.fire(this.#options);
    return this.#options;
  }

  dispose(): void {
    this.#eventEmitter.dispose();
  }
}
