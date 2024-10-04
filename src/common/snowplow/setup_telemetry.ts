import * as vscode from 'vscode';
import type { GitLabTelemetryEnvironment } from '../platform/gitlab_telemetry_environment';
import { Snowplow } from './snowplow';
import { snowplowBaseOptions } from './snowplow_options';

const IDE_EXTENSION_VERSION_SCHEMA_URL = 'iglu:com.gitlab/ide_extension_version/jsonschema/1-0-0';

function buildIdeExtensionContext(extensionContext: vscode.ExtensionContext) {
  const version = extensionContext.extension.packageJSON?.version || 'unknown';

  return {
    schema: IDE_EXTENSION_VERSION_SCHEMA_URL,
    data: {
      ide_name: 'Visual Studio Code',
      ide_vendor: 'Microsoft Corporation',
      ide_version: vscode.version,
      extension_name: 'GitLab Workflow',
      extension_version: version,
    },
  };
}

export function setupTelemetry(
  context: vscode.ExtensionContext,
  telemetryEnv: GitLabTelemetryEnvironment,
): Snowplow {
  const snowplow = Snowplow.getInstance({
    ...snowplowBaseOptions,
    enabled: () => telemetryEnv.isTelemetryEnabled(),
    ideExtensionContext: buildIdeExtensionContext(context),
  });

  return snowplow;
}
