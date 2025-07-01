import * as vscode from 'vscode';
import { SettingsDetails } from '../../common/state/settings_state_provider';
import { createFakePartial } from '../../common/test_utils/create_fake_partial';
import { createMockSettingsDetails } from '../../common/test_utils/diagnostics_configuration';
import { DesktopSettingsStateDiagnosticsRenderer } from './settings_diagnostics_renderer';

describe('SettingsStateDiagnosticsRenderer', () => {
  let renderer: DesktopSettingsStateDiagnosticsRenderer;
  let mockSettingsDetails: SettingsDetails;

  beforeEach(() => {
    renderer = new DesktopSettingsStateDiagnosticsRenderer();

    mockSettingsDetails = createMockSettingsDetails();

    jest.mocked(vscode.workspace.getConfiguration).mockReturnValue(
      createFakePartial<vscode.WorkspaceConfiguration>({
        branchProtection: true,
        showPipelineUpdateNotifications: true,
      }),
    );
  });

  describe('render', () => {
    it('should render all section headers correctly', () => {
      const result = renderer.render([mockSettingsDetails]);

      expect(result).toHaveLength(1);
      expect(result[0].title).toBe('GitLab Duo Agent Platform settings');
      expect(result[0].content).toContain('### Feature flags');
      expect(result[0].content).toContain('### GitLab Duo');
      expect(result[0].content).toContain('### Custom certificates');
      expect(result[0].content).toContain('### Code security');
      expect(result[0].content).toContain('### Other');
    });

    it('should render Custom Certificates section correctly', () => {
      const result = renderer.render([mockSettingsDetails]);

      expect(result[0].content).toContain('- Certificate authority: ca-cert');
      expect(result[0].content).toContain('- Certificate: cert-file');
      expect(result[0].content).toContain('- Certificate key: cert-key');
      expect(result[0].content).toContain('- [disabled] Ignore certificate errors');
    });

    it('should render Code Security section correctly', () => {
      const result = renderer.render([mockSettingsDetails]);

      expect(result[0].content).toContain('- [enabled] Real-time security scanning');
      expect(result[0].content).toContain('- [enabled] Scan file on save');
    });
  });

  describe('edge cases', () => {
    it('should handle missing proxy configuration values', () => {
      mockSettingsDetails.httpProxyConfiguration = {
        ca: '',
        cert: '',
        certKey: '',
      };
      const result = renderer.render([mockSettingsDetails]);
      expect(result[0].content).toContain('- Certificate authority: Not configured');
      expect(result[0].content).toContain('- Certificate: Not configured');
      expect(result[0].content).toContain('- Certificate key: Not configured');
    });
  });
});
