import vscode from 'vscode';
import { SUGGESTION_ACCEPTED_COMMAND } from '@gitlab-org/gitlab-lsp';
import { LanguageClientOptions } from 'vscode-languageclient';
import { AI_ASSISTED_CODE_SUGGESTIONS_LANGUAGES } from '../code_suggestions/constants';
import { LanguageClientFactory } from './client_factory';
import { getClientContext } from './get_client_context';
import { GitLabPlatformManager } from '../platform/gitlab_platform';
import { CONFIG_NAMESPACE } from '../constants';
import { LanguageClientWrapper } from './language_client_wrapper';
import { CodeSuggestionsStateManager } from '../code_suggestions/code_suggestions_state_manager';
import { CodeSuggestionsStatusBarItem } from '../code_suggestions/code_suggestions_status_bar_item';
import { CodeSuggestionsGutterIcon } from '../code_suggestions/code_suggestions_gutter_icon';
import { LanguageClientMiddleware } from './language_client_middleware';
import {
  COMMAND_TOGGLE_CODE_SUGGESTIONS,
  toggleCodeSuggestions,
} from '../code_suggestions/commands/toggle';
import {
  COMMAND_CODE_SUGGESTION_STREAM_ACCEPTED,
  codeSuggestionStreamAccepted,
} from '../code_suggestions/commands/code_suggestion_stream_accepted';
import { MinimumGitLabVersionPolicy } from '../gitlab/minimal_gitlab_version_policy';
import { GitLabPlatformManagerForCodeSuggestions } from '../code_suggestions/gitlab_platform_manager_for_code_suggestions';

const LANGUAGE_CLIENT_OPTIONS: LanguageClientOptions = {
  documentSelector: AI_ASSISTED_CODE_SUGGESTIONS_LANGUAGES.map(language => ({ language })),
};

export const registerLanguageServer = async (
  context: vscode.ExtensionContext,
  clientFactory: LanguageClientFactory,
  gitlabPlatformManager: GitLabPlatformManager,
) => {
  const stateManager = new CodeSuggestionsStateManager(gitlabPlatformManager);
  await stateManager.init();
  const statusBarItem = new CodeSuggestionsStatusBarItem(stateManager);
  const gutterIcon = new CodeSuggestionsGutterIcon(context, stateManager);
  const middleware = new LanguageClientMiddleware(stateManager);
  const baseAssetsUrl = vscode.Uri.joinPath(
    context.extensionUri,
    './assets/language-server/',
  ).toString();

  const client = clientFactory.createLanguageClient(context, {
    ...LANGUAGE_CLIENT_OPTIONS,
    initializationOptions: {
      ...getClientContext(),
      baseAssetsUrl,
    },
    middleware,
  });
  middleware.client = client;
  const suggestionsManager = new GitLabPlatformManagerForCodeSuggestions(gitlabPlatformManager);
  const wrapper = new LanguageClientWrapper(client, suggestionsManager, stateManager);
  await wrapper.initAndStart();
  // eslint-disable-next-line no-new
  new MinimumGitLabVersionPolicy(gitlabPlatformManager, suggestionsManager, context, stateManager);
  context.subscriptions.push(
    suggestionsManager,
    wrapper,
    vscode.commands.registerCommand(
      SUGGESTION_ACCEPTED_COMMAND,
      wrapper.sendSuggestionAcceptedEvent,
    ),
    vscode.commands.registerCommand(COMMAND_TOGGLE_CODE_SUGGESTIONS, () =>
      toggleCodeSuggestions({ stateManager }),
    ),
    vscode.commands.registerCommand(
      COMMAND_CODE_SUGGESTION_STREAM_ACCEPTED,
      codeSuggestionStreamAccepted,
    ),
    vscode.workspace.onDidChangeConfiguration(async e => {
      if (!e.affectsConfiguration(CONFIG_NAMESPACE)) {
        return;
      }

      await wrapper.syncConfig();
    }),
    gitlabPlatformManager.onAccountChange(wrapper.syncConfig),
    gitlabPlatformManager.onAccountChange(wrapper.syncConfig),
    statusBarItem,
    gutterIcon,
  );
};
