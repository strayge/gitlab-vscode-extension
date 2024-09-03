import type { LanguageServerManager } from '../language_server/language_server_manager';

export class AIContextManager {
  #languageServerManager?: LanguageServerManager;

  constructor(languageServerManager?: LanguageServerManager) {
    this.#languageServerManager = languageServerManager;
  }
}
