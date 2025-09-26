import * as vscode from 'vscode';
import { GetRepositoriesResponse, RepositoryState } from '@gitlab-org/gitlab-lsp';
import { createInterfaceId } from '@gitlab/needle';
import { log } from '../log';
import { diffEmitter } from '../utils/diff_emitter';

export interface RepositoryClient {
  getRepositories(): Promise<RepositoryState[]>;
  onRepositoriesChanged: vscode.Event<RepositoryState[]>;
  handleRepositoriesChanged(change: GetRepositoriesResponse): void;
  setRequestFunction(requestFn: (params?: unknown) => Promise<GetRepositoriesResponse>): void;
}

export const RepositoryClient = createInterfaceId<RepositoryClient>('RepositoryClient');

export class RepositoryClientImpl implements RepositoryClient {
  #emitter = diffEmitter(new vscode.EventEmitter<RepositoryState[]>());

  #cachedRepositories: RepositoryState[] = [];

  #sendRequest?: (params?: unknown) => Promise<GetRepositoriesResponse>;

  readonly onRepositoriesChanged = this.#emitter.event;

  setRequestFunction(requestFn: (params?: unknown) => Promise<GetRepositoriesResponse>) {
    this.#sendRequest = requestFn;
  }

  handleRepositoriesChanged(change: GetRepositoriesResponse) {
    const repositories = change.repositories ?? [];
    this.#cachedRepositories = repositories;
    this.#emitter.fire(repositories);
  }

  async getRepositories(): Promise<RepositoryState[]> {
    if (this.#cachedRepositories.length > 0) {
      return this.#cachedRepositories;
    }

    if (!this.#sendRequest) {
      log.warn('Repository client not initialized with request function');
      return [];
    }

    try {
      const result = await this.#sendRequest();
      const repositories = result.repositories ?? [];
      this.#cachedRepositories = repositories;
      return repositories;
    } catch (error) {
      log.error('Failed to get repositories:', error);
      return [];
    }
  }
}
