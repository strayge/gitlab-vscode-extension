import * as vscode from 'vscode';
import {
  DO_NOT_SHOW_CODE_SUGGESTIONS_VERSION_WARNING,
  MINIMUM_CODE_SUGGESTIONS_VERSION,
} from '../constants';
import { log } from '../log';
import { ifVersionGte } from '../utils/if_version_gte';
import { CodeSuggestionsStateManager } from '../code_suggestions/code_suggestions_state_manager';
import { GitLabPlatformManager } from '../platform/gitlab_platform';
import { GetRequest } from '../platform/web_ide';
import { GitLabPlatformManagerForCodeSuggestions } from '../code_suggestions/gitlab_platform_manager_for_code_suggestions';

const versionRequest: GetRequest<{ version: string }> = {
  type: 'rest',
  method: 'GET',
  path: '/version',
};
const DO_NOT_SHOW_AGAIN_TEXT = 'Do not show again';

export class MinimumGitLabVersionPolicy {
  #subscriptions: vscode.Disposable[] = [];

  #platformManager: GitLabPlatformManager;

  #codeSuggestionsPlatformManager: GitLabPlatformManagerForCodeSuggestions;

  #stateManager: CodeSuggestionsStateManager;

  #context: vscode.ExtensionContext;

  #instanceUrlsWithShownWarnings: Record<string, boolean> = {};

  constructor(
    platformManager: GitLabPlatformManager,
    codeSuggestionsPlatformManager: GitLabPlatformManagerForCodeSuggestions,
    context: vscode.ExtensionContext,
    stateManager: CodeSuggestionsStateManager,
  ) {
    this.#platformManager = platformManager;
    this.#codeSuggestionsPlatformManager = codeSuggestionsPlatformManager;
    this.#context = context;
    this.#stateManager = stateManager;

    this.#subscriptions.push(
      this.#platformManager.onAccountChange(() => this.#checkCodeSuggestionsVersion()),
      vscode.workspace.onDidChangeConfiguration(() => this.#checkCodeSuggestionsVersion()),
    );
  }

  dispose() {
    this.#subscriptions.forEach(s => s.dispose());
  }

  async #checkCodeSuggestionsVersion(): Promise<void> {
    if (this.#stateManager.isDisabledByUser()) {
      return;
    }

    const platform = await this.#codeSuggestionsPlatformManager.getGitLabPlatform();

    if (!platform) {
      return;
    }

    const resp = await platform.fetchFromApi(versionRequest);
    const version = resp?.version;

    if (!version) {
      return;
    }

    const { instanceUrl } = platform.account;

    await ifVersionGte(
      version,
      MINIMUM_CODE_SUGGESTIONS_VERSION,
      () => undefined,
      () => this.#versionIsGreaterHandler(instanceUrl, version),
    );
  }

  async #versionIsGreaterHandler(instanceUrl: string, version: string) {
    const warningMessage = new vscode.MarkdownString(`
        GitLab Duo Code Suggestions requires GitLab version 16.8 or later.
        GitLab instance located at: [${instanceUrl}](${instanceUrl}) is currently using ${version}.
        [Click here](https://docs.gitlab.com/ee/update/) to learn about upgrading.
      `);

    log.warn(warningMessage.value);

    this.#stateManager.setDisabled(true);

    if (instanceUrl in this.#instanceUrlsWithShownWarnings) return;

    const versionWarningRecords = this.#context.globalState.get<Record<string, boolean>>(
      DO_NOT_SHOW_CODE_SUGGESTIONS_VERSION_WARNING,
    );

    if (versionWarningRecords?.[instanceUrl]) return;

    this.#instanceUrlsWithShownWarnings[instanceUrl] = true;

    const action = await vscode.window.showWarningMessage(
      warningMessage.value,
      DO_NOT_SHOW_AGAIN_TEXT,
    );

    if (action === DO_NOT_SHOW_AGAIN_TEXT) {
      await this.#context.globalState.update(DO_NOT_SHOW_CODE_SUGGESTIONS_VERSION_WARNING, {
        ...versionWarningRecords,
        [instanceUrl]: true,
      });
    }
  }
}
