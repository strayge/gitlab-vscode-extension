import {
  AIContextEndpoints,
  AIContextEndpointTypes,
  AIContextItem,
  AIContextSearchQuery,
} from '@gitlab-org/gitlab-lsp/';
import type { LanguageServerManager } from '../language_server/language_server_manager';

export class AIContextManager {
  #languageServerManager?: LanguageServerManager;

  constructor(languageServerManager?: LanguageServerManager) {
    this.#languageServerManager = languageServerManager;
  }

  async #sendRequest<K extends keyof AIContextEndpointTypes>(
    method: K,
    params: AIContextEndpointTypes[K]['request'],
  ): Promise<AIContextEndpointTypes[K]['response']> {
    if (!this.#languageServerManager) {
      throw new Error('Language server manager not initialized');
    }
    return this.#languageServerManager.sendRequest(method, params) as Promise<
      AIContextEndpointTypes[K]['response']
    >;
  }

  async query(query: AIContextSearchQuery) {
    return this.#sendRequest(AIContextEndpoints.QUERY, query);
  }

  async add(item: AIContextItem) {
    return this.#sendRequest(AIContextEndpoints.ADD, item);
  }

  async remove(item: AIContextItem) {
    return this.#sendRequest(AIContextEndpoints.REMOVE, item);
  }

  async retrieveSelectedContextItemsWithContent() {
    return this.#sendRequest(AIContextEndpoints.RETRIEVE, undefined);
  }

  async getCurrentItems() {
    return this.#sendRequest(AIContextEndpoints.CURRENT_ITEMS, undefined);
  }

  async getAvailableCategories() {
    return this.#sendRequest(AIContextEndpoints.GET_PROVIDER_CATEGORIES, undefined);
  }

  async clearSelectedContextItems() {
    return this.#sendRequest(AIContextEndpoints.CLEAR, undefined);
  }
}
