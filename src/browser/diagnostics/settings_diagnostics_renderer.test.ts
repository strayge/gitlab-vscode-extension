import * as vscode from 'vscode';
import { createFakePartial } from '../../common/test_utils/create_fake_partial';
import { SettingsDetails } from '../../common/state/settings_state_provider';
import { createMockSettingsDetails } from '../../common/test_utils/diagnostics_configuration';
import { SettingsStateDiagnosticsRenderer } from './settings_diagnostics_renderer';

describe('SettingsStateDiagnosticsRenderer', () => {
  let renderer: SettingsStateDiagnosticsRenderer;
  let mockSettingsDetails: SettingsDetails;

  beforeEach(() => {
    renderer = new SettingsStateDiagnosticsRenderer();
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
      expect(result[0].content).toContain('### Other');
    });
  });
});
