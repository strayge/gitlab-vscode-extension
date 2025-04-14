import * as vscode from 'vscode';
import { CONFIG_NAMESPACE } from '../../common/constants';
import { DiagnosticsSection } from '../../common/diagnostics/diagnostics_service';
import { BaseSettingsStateDiagnosticsRenderer } from '../../common/diagnostics/settings_state_diagnostics/base_settings_diagnostics_renderer';
import { SettingsDetails } from '../../common/state/settings_state_provider';

export class SettingsStateDiagnosticsRenderer extends BaseSettingsStateDiagnosticsRenderer {
  #renderCustomCertificates(details: SettingsDetails): string[] {
    const { ignoreCertificateErrors } = details.extensionConfiguration;

    return [
      '\n### Custom Certificates',
      `- CA: ${details.httpProxyConfiguration.ca || 'Not configured'}`,
      `- Cert: ${details.httpProxyConfiguration.cert || 'Not configured'}`,
      `- Cert Key: ${details.httpProxyConfiguration.certKey || 'Not configured'}`,
      `- [${ignoreCertificateErrors ? 'enabled' : 'disabled'}] Ignore Certificate Errors`,
    ];
  }

  #renderCodeSecurity(details: SettingsDetails): string[] {
    return [
      '\n### Code Security',
      `- [${details.securityScannerConfiguration.enabled ? 'enabled' : 'disabled'}] Real Time Security Scanning`,
      `- [${details.securityScannerConfiguration.scanFileOnSave ? 'enabled' : 'disabled'}] Scan File On Save`,
    ];
  }

  #renderOther(details: SettingsDetails): string[] {
    const { debug } = details.extensionConfiguration;
    const config = vscode.workspace.getConfiguration(CONFIG_NAMESPACE);

    return [
      '\n### Other',
      `- [${debug ? 'enabled' : 'disabled'}] Debug`,
      `- [${config.branchProtection ? 'enabled' : 'disabled'}] Branch Protection`,
      `- Pipeline Git Remote Name: ${details.extensionConfiguration.pipelineGitRemoteName || 'Not configured'}`,
      `- [${config.showPipelineUpdateNotifications ? 'enabled' : 'disabled'}] Show Pipeline Update Notifications`,
    ];
  }

  protected createDiagnosticsSection(details: SettingsDetails): DiagnosticsSection {
    return {
      title: 'Duo Workflow Settings',
      content: [
        ...this.renderFeatureFlags(details),
        ...this.renderGitLabDuoPro(details),
        ...this.#renderCustomCertificates(details),
        ...this.#renderCodeSecurity(details),
        ...this.#renderOther(details),
      ].join('\n'),
    };
  }
}
