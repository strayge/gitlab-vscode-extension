import { DiagnosticsSection } from '../../common/diagnostics/diagnostics_service';
import { BaseSettingsStateDiagnosticsRenderer } from '../../common/diagnostics/settings_state_diagnostics/base_settings_diagnostics_renderer';
import { SettingsDetails } from '../../common/state/settings_state_provider';

export class SettingsStateDiagnosticsRenderer extends BaseSettingsStateDiagnosticsRenderer {
  protected createDiagnosticsSection(details: SettingsDetails): DiagnosticsSection {
    return {
      title: 'Duo Workflow Settings',
      content: [
        ...this.renderFeatureFlags(details),
        ...this.renderGitLabDuoPro(details),
        ...this.renderOther(details),
      ].join('\n'),
    };
  }
}
