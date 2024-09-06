import * as vscode from 'vscode';
import scriptContent from './with_theme_handler.template.html';
import { WebviewThemePublisher } from './types';

export const WEBVIEW_THEME_CHANGED_MESSAGE_TYPE = '__gl_theme-changed';

type WebviewThemeResponseMessage = {
  type: typeof WEBVIEW_THEME_CHANGED_MESSAGE_TYPE;
  cssVariables: Record<string, string>;
};

const isWebviewThemeResponseMessage = (message: unknown): message is WebviewThemeResponseMessage =>
  typeof message === 'object' &&
  message !== null &&
  'type' in message &&
  message.type === WEBVIEW_THEME_CHANGED_MESSAGE_TYPE;

export const withThemeHandler = (
  provider: vscode.WebviewViewProvider,
  themePublisher: WebviewThemePublisher,
): vscode.WebviewViewProvider => {
  return {
    resolveWebviewView: async (webviewView, context, token) => {
      const subscriptions = new Set<vscode.Disposable>();

      await provider.resolveWebviewView(webviewView, context, token);

      subscriptions.add(
        webviewView.webview.onDidReceiveMessage(async (message: unknown) => {
          if (isWebviewThemeResponseMessage(message)) {
            // TODO: map css variables to gitlab theme schema
            await themePublisher.publishWebviewTheme({
              styles: message.cssVariables,
            });
          }
        }),
      );

      subscriptions.add(
        vscode.window.onDidChangeActiveColorTheme(async () => {
          await webviewView.webview.postMessage({
            type: WEBVIEW_THEME_CHANGED_MESSAGE_TYPE,
          });
        }),
      );

      // eslint-disable-next-line no-param-reassign
      webviewView.webview.html = webviewView.webview.html.replace(
        '</head>',
        `${scriptContent}</head>`,
      );

      webviewView.onDidDispose(() => {
        subscriptions.forEach(subscription => subscription.dispose());
        subscriptions.clear();
      });
    },
  };
};
