import * as vscode from 'vscode';
import { SettingsDetails } from '../../common/state/settings_state_provider';
import { createFakePartial } from '../../common/test_utils/create_fake_partial';
import {
  DuoChatConfiguration,
  DuoCodeSuggestionsConfiguration,
  SecurityScannerConfiguration,
  httpAgentConfiguration,
} from '../../common/utils/extension_configuration';
import { ExtensionConfiguration } from '../../common/utils/extension_configuration_service';
import { FeatureFlag } from '../../common/feature_flags/constants';
import { SettingsStateDiagnosticsRenderer } from './settings_diagnostics_renderer';

describe('SettingsStateDiagnosticsRenderer', () => {
  let renderer: SettingsStateDiagnosticsRenderer;
  let mockSettingsDetails: SettingsDetails;

  beforeEach(() => {
    renderer = new SettingsStateDiagnosticsRenderer();

    mockSettingsDetails = {
      extensionConfiguration: createFakePartial<ExtensionConfiguration>({
        duo: {
          enabledWithoutGitLabProject: false,
          workflow: {
            useDocker: true,
            dockerSocket: '/var/run/docker.sock',
          },
        },
        featureFlags: createFakePartial<Record<FeatureFlag, boolean>>({
          languageServer: true,
        }),
        debug: false,
        ignoreCertificateErrors: false,
        pipelineGitRemoteName: 'origin',
      }),
      duoCodeSuggestionsConfiguration: createFakePartial<DuoCodeSuggestionsConfiguration>({
        enabledSupportedLanguages: {
          javascript: true,
          python: false,
          ruby: true,
        },
        enabled: true,
        additionalLanguages: ['go', 'rust'],
        openTabsContext: true,
      }),
      duoChatConfiguration: createFakePartial<DuoChatConfiguration>({
        enabled: true,
      }),
      httpProxyConfiguration: createFakePartial<httpAgentConfiguration>({
        ca: 'ca-cert',
        cert: 'cert-file',
        certKey: 'cert-key',
      }),
      securityScannerConfiguration: createFakePartial<SecurityScannerConfiguration>({
        enabled: true,
        scanFileOnSave: true,
      }),
    };

    jest.mocked(vscode.workspace.getConfiguration).mockReturnValue(
      createFakePartial<vscode.WorkspaceConfiguration>({
        branchProtection: true,
        showPipelineUpdateNotifications: true,
      }),
    );
  });

  describe('render', () => {
    it('should render all sections correctly', () => {
      const result = renderer.render([mockSettingsDetails]);

      expect(result).toHaveLength(1);
      expect(result[0].title).toBe('Duo Workflow Settings');
      expect(result[0].content).toContain('### Feature Flags');
      expect(result[0].content).toContain('### GitLab Duo Pro');
      expect(result[0].content).toContain('### Custom Certificates');
      expect(result[0].content).toContain('### Code Security');
      expect(result[0].content).toContain('### Other');
    });

    it('should render Feature Flags section correctly', () => {
      const result = renderer.render([mockSettingsDetails]);

      expect(result[0].content).toContain('- [enabled] languageServer');
    });

    it('should render GitLab Duo Pro section correctly', () => {
      const result = renderer.render([mockSettingsDetails]);

      expect(result[0].content).toContain('- Disabled Supported Languages: python');
      expect(result[0].content).toContain('- Additional Enabled Languages: go, rust');
      expect(result[0].content).toContain('- [disabled] Enabled Without GitLab Project');
      expect(result[0].content).toContain('- [enabled] Open Tabs Context');
      expect(result[0].content).toContain('- Docker Socket: /var/run/docker.sock');
    });

    it('should render Custom Certificates section correctly', () => {
      const result = renderer.render([mockSettingsDetails]);

      expect(result[0].content).toContain('- CA: ca-cert');
      expect(result[0].content).toContain('- Cert: cert-file');
      expect(result[0].content).toContain('- Cert Key: cert-key');
      expect(result[0].content).toContain('- [disabled] Ignore Certificate Errors');
    });

    it('should render Code Security section correctly', () => {
      const result = renderer.render([mockSettingsDetails]);

      expect(result[0].content).toContain('- [enabled] Real Time Security Scanning');
      expect(result[0].content).toContain('- [enabled] Scan File On Save');
    });

    it('should render Other section correctly', () => {
      const result = renderer.render([mockSettingsDetails]);

      expect(result[0].content).toContain('- [disabled] Debug');
      expect(result[0].content).toContain('- [enabled] Branch Protection');
      expect(result[0].content).toContain('- Pipeline Git Remote Name: origin');
      expect(result[0].content).toContain('- [enabled] Show Pipeline Update Notifications');
    });
  });

  describe('edge cases', () => {
    it('should handle empty feature flags', () => {
      mockSettingsDetails.extensionConfiguration.featureFlags = {};
      const result = renderer.render([mockSettingsDetails]);
      expect(result[0].content).not.toContain('### Feature Flags');
    });

    it('should handle empty additional languages', () => {
      mockSettingsDetails.duoCodeSuggestionsConfiguration.additionalLanguages = [];
      const result = renderer.render([mockSettingsDetails]);
      expect(result[0].content).toContain('- Additional Enabled Languages: None');
    });

    it('should handle no disabled languages', () => {
      mockSettingsDetails.duoCodeSuggestionsConfiguration.enabledSupportedLanguages = {
        javascript: true,
        python: true,
        ruby: true,
      };
      const result = renderer.render([mockSettingsDetails]);
      expect(result[0].content).toContain('- Disabled Supported Languages: None');
    });

    it('should handle missing Docker socket when Docker is disabled', () => {
      mockSettingsDetails.extensionConfiguration.duo.workflow.useDocker = false;
      const result = renderer.render([mockSettingsDetails]);
      expect(result[0].content).not.toContain('Docker Socket:');
    });

    it('should handle missing proxy configuration values', () => {
      mockSettingsDetails.httpProxyConfiguration = {
        ca: '',
        cert: '',
        certKey: '',
      };
      const result = renderer.render([mockSettingsDetails]);
      expect(result[0].content).toContain('- CA: Not configured');
      expect(result[0].content).toContain('- Cert: Not configured');
      expect(result[0].content).toContain('- Cert Key: Not configured');
    });
  });
});
