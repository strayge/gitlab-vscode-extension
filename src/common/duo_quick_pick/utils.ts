import vscode from 'vscode';
import { CONFIG_NAMESPACE } from '../constants';
import { getAiAssistedCodeSuggestionsConfiguration } from '../utils/extension_configuration';
import {
  CODE_SUGGESTIONS_ENABLED,
  CODE_SUGGESTIONS_DISABLED,
  CODE_SUGGESTIONS_DESCRIPTION,
  DUO_CHAT_ENABLED,
  DUO_CHAT_DISABLED,
  ENABLE_CODE_SUGGESTIONS,
  DISABLE_CODE_SUGGESTIONS,
} from './constants';

export const generateQuickPickItem = (
  label: string,
  description?: string,
): vscode.QuickPickItem => ({
  label,
  description,
});

const getCurrentFileLanguage = (): string | undefined => {
  const activeEditor = vscode.window.activeTextEditor;
  return activeEditor ? activeEditor.document.languageId : undefined;
};

const isLanguageEnabled = (language: string) => {
  const { enabledSupportedLanguages, additionalLanguages } =
    getAiAssistedCodeSuggestionsConfiguration();
  return enabledSupportedLanguages[language] || additionalLanguages.includes(language);
};

export const generateCodeSuggestionsStatusItem = (
  globallyEnabled: boolean,
): vscode.QuickPickItem => {
  let isEnabled = globallyEnabled;
  const language = getCurrentFileLanguage();
  if (language) {
    isEnabled = globallyEnabled && isLanguageEnabled(language);
  }
  const label = isEnabled ? CODE_SUGGESTIONS_ENABLED : CODE_SUGGESTIONS_DISABLED;
  return generateQuickPickItem(label, CODE_SUGGESTIONS_DESCRIPTION);
};

export const generateDuoChatStatusItem = (): vscode.QuickPickItem => {
  const workspaceConfig = vscode.workspace.getConfiguration(CONFIG_NAMESPACE);
  const label = workspaceConfig?.duoChat?.enabled ? DUO_CHAT_ENABLED : DUO_CHAT_DISABLED;
  return generateQuickPickItem(label);
};

export const generateCodeSuggestionsToggleItem = (enabled: boolean): vscode.QuickPickItem => {
  const label = enabled ? DISABLE_CODE_SUGGESTIONS : ENABLE_CODE_SUGGESTIONS;
  return generateQuickPickItem(label);
};

export const generateCodeSuggestionsLangToggleItem = (
  globallyEnabled: boolean,
): vscode.QuickPickItem | undefined => {
  let quickPickItem;
  const language = getCurrentFileLanguage();

  if (globallyEnabled && language) {
    const action = isLanguageEnabled(language) ? DISABLE_CODE_SUGGESTIONS : ENABLE_CODE_SUGGESTIONS;
    const label = `${action} for ${language}`;

    quickPickItem = generateQuickPickItem(label);
  }

  return quickPickItem;
};
