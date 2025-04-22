import { SettingsDetails } from '../../state/settings_state_provider';

export const renderFeatureFlags = (details: SettingsDetails): string => {
  const { featureFlags } = details.extensionConfiguration;

  const flagEntries = Object.entries(featureFlags).map(
    ([flagName, isEnabled]) => `- [${isEnabled ? 'enabled' : 'disabled'}] ${flagName}`,
  );

  if (flagEntries.length === 0) {
    return '';
  }

  return ['### Feature flags', ...flagEntries].join('\n');
};

export const renderGitLabDuoPro = (details: SettingsDetails): string => {
  const { duo } = details.extensionConfiguration;
  const disabledLanguages = Object.keys(
    details.duoCodeSuggestionsConfiguration.enabledSupportedLanguages,
  ).filter(lang => !details.duoCodeSuggestionsConfiguration.enabledSupportedLanguages[lang]);
  const additionalLanguages =
    details.duoCodeSuggestionsConfiguration.additionalLanguages.join(', ') || 'None';

  return [
    '\n### GitLab Duo',
    `- Disabled supported languages: ${disabledLanguages.length > 0 ? disabledLanguages.join(', ') : 'None'}`,
    `- Additional enabled languages: ${additionalLanguages}`,
    `- [${details.duoCodeSuggestionsConfiguration.enabled ? 'enabled' : 'disabled'}] Duo Code Suggestions`,
    `- [${details.duoChatConfiguration.enabled ? 'enabled' : 'disabled'}] Duo Chat`,
    `- [${duo.enabledWithoutGitLabProject ? 'enabled' : 'disabled'}] Enabled without GitLab project`,
    `- [${details.duoCodeSuggestionsConfiguration.openTabsContext ? 'enabled' : 'disabled'}] Open files as context`,
    `- [${duo.workflow.useDocker ? 'enabled' : 'disabled'}] Use Docker`,
    duo.workflow.useDocker ? `- Docker socket: ${duo.workflow.dockerSocket}` : '',
  ]
    .filter(Boolean)
    .join('\n');
};

export const renderOther = (details: SettingsDetails): string => {
  const { debug } = details.extensionConfiguration;
  return ['\n### Other', `- [${debug ? 'enabled' : 'disabled'}] Debug`].join('\n');
};
