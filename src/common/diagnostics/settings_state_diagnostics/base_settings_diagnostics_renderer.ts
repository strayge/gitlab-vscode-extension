import { DiagnosticsRenderer, DiagnosticsSection } from '../diagnostics_service';
import { SettingsDetails, SettingsDetailsStateKey } from '../../state/settings_state_provider';

export abstract class BaseSettingsStateDiagnosticsRenderer
  implements DiagnosticsRenderer<[SettingsDetails]>
{
  keys = [SettingsDetailsStateKey] as const;

  renderFeatureFlags(details: SettingsDetails): string[] {
    const { featureFlags } = details.extensionConfiguration;

    const flagEntries = Object.entries(featureFlags).map(
      ([flagName, isEnabled]) => `- [${isEnabled ? 'enabled' : 'disabled'}] ${flagName}`,
    );

    if (flagEntries.length === 0) {
      return [];
    }

    return ['### Feature Flags', ...flagEntries];
  }

  renderGitLabDuoPro(details: SettingsDetails): string[] {
    const { duo } = details.extensionConfiguration;
    const disabledLanguages = Object.keys(
      details.duoCodeSuggestionsConfiguration.enabledSupportedLanguages,
    ).filter(lang => !details.duoCodeSuggestionsConfiguration.enabledSupportedLanguages[lang]);
    const additionalLanguages =
      details.duoCodeSuggestionsConfiguration.additionalLanguages.join(', ') || 'None';

    return [
      '\n### GitLab Duo Pro',
      `- Disabled Supported Languages: ${disabledLanguages.length > 0 ? disabledLanguages.join(', ') : 'None'}`,
      `- Additional Enabled Languages: ${additionalLanguages}`,
      `- [${details.duoCodeSuggestionsConfiguration.enabled ? 'enabled' : 'disabled'}] Duo Code Suggestions`,
      `- [${details.duoChatConfiguration.enabled ? 'enabled' : 'disabled'}] Duo Chat`,
      `- [${duo.enabledWithoutGitLabProject ? 'enabled' : 'disabled'}] Enabled Without GitLab Project`,
      `- [${details.duoCodeSuggestionsConfiguration.openTabsContext ? 'enabled' : 'disabled'}] Open Tabs Context`,
      `- [${duo.workflow.useDocker ? 'enabled' : 'disabled'}] Use Docker`,
      duo.workflow.useDocker ? `- Docker Socket: ${duo.workflow.dockerSocket}` : '',
    ].filter(Boolean);
  }

  protected renderOther(details: SettingsDetails): string[] {
    const { debug } = details.extensionConfiguration;
    return ['\n### Other', `- [${debug ? 'enabled' : 'disabled'}] Debug`];
  }

  protected abstract createDiagnosticsSection(details: SettingsDetails): DiagnosticsSection;

  render([settingsDetails]: [SettingsDetails]): DiagnosticsSection[] {
    return [this.createDiagnosticsSection(settingsDetails)];
  }
}
