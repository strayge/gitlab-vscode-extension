import {
  DiagnosticsRenderer,
  DiagnosticsSection,
} from '../../common/diagnostics/diagnostics_service';
import {
  renderFeatureFlags,
  renderGitLabDuoPro,
  renderOther,
} from '../../common/diagnostics/settings_state_diagnostics/base_settings_diagnostics_renderer';
import {
  SettingsDetails,
  SettingsDetailsStateKey,
} from '../../common/state/settings_state_provider';

export class SettingsStateDiagnosticsRenderer implements DiagnosticsRenderer<[SettingsDetails]> {
  keys = [SettingsDetailsStateKey] as const;

  render([settingsDetails]: [SettingsDetails]): DiagnosticsSection[] {
    const sectionRenderers = [renderFeatureFlags, renderGitLabDuoPro, renderOther];
    return [
      {
        title: 'GitLab Duo Agent Platform settings',
        content: sectionRenderers.map(sr => sr(settingsDetails)).join('\n'),
      },
    ];
  }
}
