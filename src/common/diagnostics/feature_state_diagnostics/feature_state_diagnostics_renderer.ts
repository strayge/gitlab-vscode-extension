import {
  AUTHENTICATION_REQUIRED,
  CHAT,
  CHAT_AUTHENTICATION_REQUIRED,
  CHAT_DISABLED_BY_USER,
  CHAT_NO_LICENSE,
  CHAT_INCLUDE_TERMINAL_CONTEXT_UNAVAILABLE,
  CODE_SUGGESTIONS,
  DISABLED_LANGUAGE,
  DUO_DISABLED_FOR_PROJECT,
  FeatureState,
  FeatureStateCheck,
  INVALID_TOKEN,
  StateCheckId,
  SUGGESTIONS_API_ERROR,
  SUGGESTIONS_AUTHENTICATION_REQUIRED,
  SUGGESTIONS_DISABLED_BY_USER,
  SUGGESTIONS_NO_LICENSE,
  UNSUPPORTED_GITLAB_VERSION,
  UNSUPPORTED_LANGUAGE,
} from '@gitlab-org/gitlab-lsp';
import { DiagnosticsRenderer, DiagnosticsSection } from '../diagnostics_service';
import {
  AllFeaturesState,
  LanguageServerFeatureStateKey,
} from '../../language_server/language_server_feature_state_provider';

// FIXME: Move this mapping to LS as a SSOT for all extensions
// https://gitlab.com/gitlab-org/editor-extensions/gitlab-lsp/-/issues/929
const LABELS: Record<StateCheckId, string | undefined> = {
  [AUTHENTICATION_REQUIRED]: 'User is authenticated',
  [INVALID_TOKEN]: 'Token is valid',
  [SUGGESTIONS_AUTHENTICATION_REQUIRED]: 'User is authenticated',
  [SUGGESTIONS_NO_LICENSE]: 'Valid GitLab Duo Pro license',
  [CHAT_AUTHENTICATION_REQUIRED]: 'User is authenticated',
  [CHAT_NO_LICENSE]: 'Valid GitLab Duo Pro license',
  [CHAT_INCLUDE_TERMINAL_CONTEXT_UNAVAILABLE]: 'Include terminal context is enabled for user',
  [DUO_DISABLED_FOR_PROJECT]: 'GitLab Duo is enabled for the open project(s)',
  [UNSUPPORTED_GITLAB_VERSION]: 'The GitLab instance version supports Code Suggestions',
  // [UNSUPPORTED_LANGUAGE]: "Code Suggestions are supported for the current file's language",
  [UNSUPPORTED_LANGUAGE]: undefined,
  // [DISABLED_LANGUAGE]: "Code suggestions are enabled for the current file's language",
  [DISABLED_LANGUAGE]: undefined,
  [SUGGESTIONS_API_ERROR]: 'Code Suggestions API connection is working',
  [CHAT_DISABLED_BY_USER]: 'Chat is enabled in settings',
  [SUGGESTIONS_DISABLED_BY_USER]: 'Code Suggestions are enabled in settings',
};

const checkEnabledMapper = ({ engaged, checkId }: FeatureStateCheck<StateCheckId>) =>
  `${engaged ? '❌ [false]' : '✅ [true]'} ${LABELS[checkId]}`;

const createFeatureStateDiagnosticsSection = (
  title: string,
  checks: FeatureState,
): DiagnosticsSection => {
  const diagnosticsChecks = checks.allChecks?.filter(ch => LABELS[ch.checkId]);
  const onOff = diagnosticsChecks?.find(ch => ch.engaged) ? 'Off' : 'On';

  return {
    title: `${title} (${onOff})`,
    content: diagnosticsChecks?.map(checkEnabledMapper).join('\n') || '',
  };
};

export class FeatureStateDiagnosticsRenderer implements DiagnosticsRenderer<[AllFeaturesState]> {
  keys = [LanguageServerFeatureStateKey] as const;

  render([state]: [AllFeaturesState]): DiagnosticsSection[] {
    if (state[CODE_SUGGESTIONS].allChecks?.length === 0 && state[CHAT].allChecks?.length === 0) {
      return [];
    }

    return [
      createFeatureStateDiagnosticsSection('GitLab Duo Code Suggestions', state[CODE_SUGGESTIONS]),
      createFeatureStateDiagnosticsSection('GitLab Duo Chat', state[CHAT]),
    ];
  }
}
