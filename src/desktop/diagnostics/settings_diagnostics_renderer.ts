import {
  DiagnosticsRenderer,
  DiagnosticsSection,
} from '../../common/diagnostics/diagnostics_service';
import {
  SettingsDetails,
  SettingsDetailsStateKey,
} from '../../common/state/settings_state_provider';
import {
  renderFeatureFlags,
  renderGitLabDuoPro,
  renderOther,
} from '../../common/diagnostics/settings_state_diagnostics/base_settings_diagnostics_renderer';

const renderCustomCertificates = (details: SettingsDetails): string => {
  const { ignoreCertificateErrors } = details.extensionConfiguration;

  return [
    '\n### Custom certificates',
    `- Certificate authority: ${details.httpProxyConfiguration.ca || 'Not configured'}`,
    `- Certificate: ${details.httpProxyConfiguration.cert || 'Not configured'}`,
    `- Certificate key: ${details.httpProxyConfiguration.certKey || 'Not configured'}`,
    `- [${ignoreCertificateErrors ? 'enabled' : 'disabled'}] Ignore certificate errors`,
  ].join('\n');
};

const renderCodeSecurity = (details: SettingsDetails): string => {
  return [
    '\n### Code security',
    `- [${details.securityScannerConfiguration.enabled ? 'enabled' : 'disabled'}] Real-time security scanning`,
    `- [${details.securityScannerConfiguration.scanFileOnSave ? 'enabled' : 'disabled'}] Scan file on save`,
  ].join('\n');
};

export class DesktopSettingsStateDiagnosticsRenderer
  implements DiagnosticsRenderer<[SettingsDetails]>
{
  keys = [SettingsDetailsStateKey] as const;

  render([settingsDetails]: [SettingsDetails]): DiagnosticsSection[] {
    const sectionRenderers = [
      renderFeatureFlags,
      renderGitLabDuoPro,
      renderOther,
      renderCustomCertificates,
      renderCodeSecurity,
    ];
    return [
      {
        title: 'GitLab Duo Agent Platform settings',
        content: sectionRenderers.map(sr => sr(settingsDetails)).join('\n'),
      },
    ];
  }
}
