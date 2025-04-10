import * as vscode from 'vscode';
import { DiagnosticsSection, DiagnosticsRenderer } from '../diagnostics_service';
import { SettingsDetails, SettingsDetailsStateKey } from '../../state/settings_state_provider';
import { CONFIG_NAMESPACE } from '../../constants';

const renderFeatureFlags = (details: SettingsDetails) => {
  const { featureFlags } = details.extensionConfiguration;

  const flagEntries = Object.entries(featureFlags).map(
    ([flagName, isEnabled]) => `- [${isEnabled ? 'enabled' : 'disabled'}] ${flagName}`,
  );

  if (flagEntries.length === 0) {
    return [];
  }

  return ['### Feature flags', ...flagEntries];
};

const renderGitLabDuoPro = (details: SettingsDetails) => {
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
    `- [${duo.enabledWithoutGitLabProject ? 'enabled' : 'disabled'}] Enabled without GitLab project`,
    `- [${details.duoCodeSuggestionsConfiguration.openTabsContext ? 'enabled' : 'disabled'}] Open files as context`,
    `- [${duo.workflow.useDocker ? 'enabled' : 'disabled'}] Use Docker`,
    duo.workflow.useDocker ? `- Docker socket: ${duo.workflow.dockerSocket}` : '',
  ].filter(Boolean);
};

const renderCustomCertificates = (details: SettingsDetails) => {
  const { ignoreCertificateErrors } = details.extensionConfiguration;

  return [
    '\n### Custom Certificates',
    `- CA: ${details.httpProxyConfiguration.ca || 'Not configured'}`,
    `- Cert: ${details.httpProxyConfiguration.cert || 'Not configured'}`,
    `- Cert Key: ${details.httpProxyConfiguration.certKey || 'Not configured'}`,
    `- [${ignoreCertificateErrors ? 'enabled' : 'disabled'}] Ignore certificate errors`,
  ];
};

const renderCodeSecurity = (details: SettingsDetails) => {
  return [
    '\n### Code Security',
    `- [${details.securityScannerConfiguration.enabled ? 'enabled' : 'disabled'}] Real-time security scanning`,
    `- [${details.securityScannerConfiguration.scanFileOnSave ? 'enabled' : 'disabled'}] Scan file on save`,
  ];
};

const renderOther = (details: SettingsDetails) => {
  const { debug } = details.extensionConfiguration;
  const config = vscode.workspace.getConfiguration(CONFIG_NAMESPACE);

  return [
    '\n### Other',
    `- [${debug ? 'enabled' : 'disabled'}] Debug`,
    `- [${config.branchProtection ? 'enabled' : 'disabled'}] Branch protection`,
    `- Pipeline Git Remote Name: ${details.extensionConfiguration.pipelineGitRemoteName || 'Not configured'}`,
    `- [${config.showPipelineUpdateNotifications ? 'enabled' : 'disabled'}] Show pipeline update notifications`,
  ];
};

const createSettingsStateDiagnosticsSection = (details: SettingsDetails): DiagnosticsSection => {
  return {
    title: 'Duo Workflow settings',
    content: [
      ...renderFeatureFlags(details),
      ...renderGitLabDuoPro(details),
      ...renderCustomCertificates(details),
      ...renderCodeSecurity(details),
      ...renderOther(details),
    ].join('\n'),
  };
};

export class SettingsStateDiagnosticsRenderer implements DiagnosticsRenderer<[SettingsDetails]> {
  keys = [SettingsDetailsStateKey] as const;

  render([settingsDetails]: [SettingsDetails]): DiagnosticsSection[] {
    return [createSettingsStateDiagnosticsSection(settingsDetails)];
  }
}

export { SettingsDetailsStateKey };
