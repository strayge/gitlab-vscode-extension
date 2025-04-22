import * as vscode from 'vscode';
import { createFakePartial } from '../../test_utils/create_fake_partial';
import { SettingsDetails } from '../../state/settings_state_provider';
import { createMockSettingsDetails } from '../../test_utils/diagnostics_configuration';
import {
  renderFeatureFlags,
  renderGitLabDuoPro,
  renderOther,
} from './base_settings_diagnostics_renderer';

describe('Base Settings Diagnostics Renderer', () => {
  let mockSettingsDetails: SettingsDetails;

  beforeEach(() => {
    mockSettingsDetails = createMockSettingsDetails();

    jest.mocked(vscode.workspace.getConfiguration).mockReturnValue(
      createFakePartial<vscode.WorkspaceConfiguration>({
        branchProtection: true,
        showPipelineUpdateNotifications: true,
      }),
    );
  });

  it('should render Feature Flags section correctly', () => {
    const result = renderFeatureFlags(mockSettingsDetails);

    expect(result).toContain('### Feature flags');
    expect(result).toContain('- [enabled] languageServer');
  });

  it('should render GitLab Duo Pro section correctly', () => {
    const result = renderGitLabDuoPro(mockSettingsDetails);

    expect(result).toContain('- Additional enabled languages: go, rust');
    expect(result).toContain('- [disabled] Enabled without GitLab project');
    expect(result).toContain('- [enabled] Open files as context');
    expect(result).toContain('- [enabled] Use Docker');
    expect(result).toContain('- Docker socket: /var/run/docker.sock');
  });

  it('should render Other section correctly', () => {
    const result = renderOther(mockSettingsDetails);

    expect(result).toContain('- [disabled] Debug');
  });

  describe('edge cases', () => {
    it('should handle empty feature flags', () => {
      mockSettingsDetails.extensionConfiguration.featureFlags = {};
      const result = renderFeatureFlags(mockSettingsDetails);
      expect(result).not.toContain('### Feature Flags');
    });

    it('should handle empty additional languages', () => {
      mockSettingsDetails.duoCodeSuggestionsConfiguration.additionalLanguages = [];
      const result = renderGitLabDuoPro(mockSettingsDetails);
      expect(result).toContain('- Additional enabled languages: None');
    });

    it('should handle no disabled languages', () => {
      mockSettingsDetails.duoCodeSuggestionsConfiguration.enabledSupportedLanguages = {
        javascript: true,
        python: true,
        ruby: true,
      };
      const result = renderGitLabDuoPro(mockSettingsDetails);
      expect(result).toContain('- Disabled supported languages: None');
    });

    it('should handle missing Docker socket when Docker is disabled', () => {
      mockSettingsDetails.extensionConfiguration.duo.workflow.useDocker = false;
      const result = renderGitLabDuoPro(mockSettingsDetails);
      expect(result).not.toContain('Docker socket:');
    });
  });
});
