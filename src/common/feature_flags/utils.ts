import * as vscode from 'vscode';

export const setFeatureFlagContext = (name: string, enabled: boolean) =>
  vscode.commands.executeCommand('setContext', `gitlab.featureFlags.${name}`, enabled);

export const setWebviewAvailabilityContext = (
  webviewId: string,
  available: boolean,
): Thenable<unknown> =>
  vscode.commands.executeCommand('setContext', `gitlab.webview.${webviewId}.available`, available);
