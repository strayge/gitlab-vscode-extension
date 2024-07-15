import * as vscode from 'vscode';
import { CONFIG_NAMESPACE } from '../constants';
import {
  AI_ASSISTED_CODE_SUGGESTIONS_CONFIG_NAMESPACE,
  AI_ASSISTED_CODE_SUGGESTIONS_LANGUAGES,
} from '../code_suggestions/constants';
import { CustomQuery } from '../gitlab/custom_query';
import { getConfigurationTargetForKey } from './get_configuration_target_for_key';
import { FeatureFlag } from '../feature_flags/constants';

// These constants represent `settings.json` keys. Other constants belong to `constants.ts`.
export const GITLAB_DEBUG_MODE = 'gitlab.debug';
export const AI_ASSISTED_CODE_SUGGESTIONS_MODE = 'gitlab.aiAssistedCodeSuggestions.enabled';
export const AI_ASSISTED_CODE_SUGGESTIONS_SUPPORTED_LANGUAGES =
  'gitlab.aiAssistedCodeSuggestions.enabledSupportedLanguages';
export const AI_ASSISTED_CODE_SUGGESTIONS_USER_LANGUAGES =
  'gitlab.aiAssistedCodeSuggestions.additionalLanguages';
/** Configuration namespace with boolean flag that tells us if we should start Language Server in debugging mode. */
export const CONFIG_LS_DEBUG = 'gitlab.ls.debug';

export interface ExtensionConfiguration {
  pipelineGitRemoteName?: string;
  debug: boolean;
  languageServerDebug: boolean;
  /** this is an undocumented setting to help us test telemetry changes by pointing them to local snowplow instance */
  trackingUrl: string;
  ignoreCertificateErrors: boolean;
  featureFlags: Partial<Record<FeatureFlag, boolean>>;
  customQueries: CustomQuery[];
}

export interface AiAssistedCodeSuggestionsConfiguration {
  enabled?: boolean;
  preferredAccount?: string;
  suggestionsCache?: { enabled?: boolean };
  additionalLanguages?: string[];
  enabledSupportedLanguages?: Record<string, boolean>;
  openTabsContext?: boolean;
}

export interface AiAssistedCodeSuggestionsParsedLanguagesSettings {
  disabledSupported: string[];
  enabledUnsupported: string[];
}

export interface httpAgentConfiguration {
  ca?: string;
  cert?: string;
  certKey?: string;
}

// VS Code returns a value or `null` but undefined is better for using default function arguments
const turnNullToUndefined = <T>(val: T | null | undefined): T | undefined => val ?? undefined;

export function getExtensionConfiguration(): ExtensionConfiguration {
  const workspaceConfig = vscode.workspace.getConfiguration(CONFIG_NAMESPACE);

  return {
    pipelineGitRemoteName: turnNullToUndefined(workspaceConfig?.pipelineGitRemoteName),
    featureFlags: workspaceConfig?.featureFlags ?? {},
    debug: workspaceConfig?.debug || false,
    languageServerDebug: vscode.workspace.getConfiguration().get(CONFIG_LS_DEBUG) || false,
    ignoreCertificateErrors: workspaceConfig?.ignoreCertificateErrors || false,
    customQueries: workspaceConfig?.customQueries || [],
    trackingUrl: turnNullToUndefined(workspaceConfig?.trackingUrl),
  };
}

export function getAiAssistedCodeSuggestionsConfiguration(): AiAssistedCodeSuggestionsConfiguration {
  const aiAssistedCodeSuggestionsConfig = vscode.workspace.getConfiguration(
    AI_ASSISTED_CODE_SUGGESTIONS_CONFIG_NAMESPACE,
  );
  return {
    enabled: aiAssistedCodeSuggestionsConfig.enabled,
    preferredAccount: aiAssistedCodeSuggestionsConfig.preferredAccount,
    suggestionsCache: aiAssistedCodeSuggestionsConfig.suggestionsCache,
    additionalLanguages: aiAssistedCodeSuggestionsConfig.additionalLanguages,
    enabledSupportedLanguages: aiAssistedCodeSuggestionsConfig.enabledSupportedLanguages,
    openTabsContext: aiAssistedCodeSuggestionsConfig.openTabsContext ?? true,
  };
}

export function getHttpAgentConfiguration(): httpAgentConfiguration {
  const workspaceConfig = vscode.workspace.getConfiguration(CONFIG_NAMESPACE);
  return {
    ca: workspaceConfig.ca,
    cert: workspaceConfig.cert,
    certKey: workspaceConfig.certKey,
  };
}

/**
 * Calls `config.update` but uses `getConfigurationTargetForKey` to make
 * sure we pick the right ConfigurationTarget
 */
const updateConfig = <T>(config: vscode.WorkspaceConfiguration, key: string, value: T) => {
  const target = getConfigurationTargetForKey(config, key);
  return config.update(key, value, target);
};

/**
 * Set 'gitlab.aiAssistedCodeSuggestions' configuration values from the given object.
 *
 * To remove a configuration key, use `undefined` as the value. This behavior
 * comes from the underlying `WorkspaceConfiguration#update` method.
 *
 * To avoid unnecessary writes to user and/or workspace configuration files,
 * only provide object properties for settings that will actually change. In
 * other words:
 *
 *     // Bad
 *     setAiAssistedCodeSuggestionsConfiguration({
 *       ...getAiAssistedCodeSuggestionsConfiguration(),
 *       foo,
 *       bar,
 *     })
 *
 *     // Good
 *     setAiAssistedCodeSuggestionsConfiguration({
 *       foo,
 *       bar,
 *     })
 */
export async function setAiAssistedCodeSuggestionsConfiguration(
  config: AiAssistedCodeSuggestionsConfiguration,
) {
  const aiAssistedCodeSuggestionsConfig = vscode.workspace.getConfiguration(
    AI_ASSISTED_CODE_SUGGESTIONS_CONFIG_NAMESPACE,
  );

  for (const [key, value] of Object.entries(config)) {
    // eslint-disable-next-line no-await-in-loop
    await updateConfig(aiAssistedCodeSuggestionsConfig, key, value);
  }
}

/**
 * Parse configuration values and return a denylist representation of the
 * user's settings for Code Suggestion languages.
 *
 * This transforms the `enabledSupportedLanguages` VS Code setting into an
 * array of disabled, supported languages. This distinction is necessary as the
 * setting is presented as a checklist of enabled supported languages, but the
 * language server expects a list of disabled languages.
 *
 * See https://gitlab.com/gitlab-org/editor-extensions/gitlab-lsp/-/issues/174
 * for more details.
 *
 * Finally, user-edited VS Code settings may not follow the schema, so we need
 * to take care when reading out the values, even though the configuration
 * values supposedly have the correct type.
 */
export const parseLanguageConfiguration = (
  config: Pick<
    AiAssistedCodeSuggestionsConfiguration,
    'enabledSupportedLanguages' | 'additionalLanguages'
  >,
): AiAssistedCodeSuggestionsParsedLanguagesSettings => {
  const { enabledSupportedLanguages, additionalLanguages } = config;

  const disabledSupported = Object.entries(enabledSupportedLanguages ?? {}).reduce(
    (acc: string[], [languageId, isEnabled]) => {
      // Explicitly check against boolean value, since configuration could be
      // hand-written incorrectly with misleading (falsy) types.
      if (isEnabled === false) {
        acc.push(languageId);
      }

      return acc;
    },
    [],
  );

  const enabledUnsupported = Array.isArray(additionalLanguages) ? additionalLanguages.slice() : [];

  return {
    disabledSupported,
    enabledUnsupported,
  };
};

export const getAIAssistedCodeSuggestionsLanguages = () => {
  const { disabledSupported, enabledUnsupported } = parseLanguageConfiguration(
    getAiAssistedCodeSuggestionsConfiguration(),
  );

  const languages = new Set(AI_ASSISTED_CODE_SUGGESTIONS_LANGUAGES);

  for (const language of enabledUnsupported) {
    languages.add(language);
  }

  for (const language of disabledSupported) {
    languages.delete(language);
  }

  return Array.from(languages);
};
