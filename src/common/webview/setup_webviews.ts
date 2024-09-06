import * as vscode from 'vscode';
import { DUO_CHAT_WEBVIEW_ID } from '../constants';
import { LsWebviewController } from './ls_webview_controller';
import { WebviewInfo, WebviewInfoProvider } from './webview_info_provider';
import { withThemeHandler } from './theme/with_theme_handler';
import { WebviewThemePublisher } from './theme/types';

// webviews that show in the VS Code panels (rather than in the editor window)
const FIXED_WEBVIEW_IDS = [DUO_CHAT_WEBVIEW_ID];

const setupWebview = async (
  webviewInfo: WebviewInfo,
  themePublisher: WebviewThemePublisher,
): Promise<vscode.Disposable> => {
  const viewId = `gl.webview.${webviewInfo.id}`;
  const controller = new LsWebviewController({
    viewId,
    url: new URL(webviewInfo.uris[0]), // FIXME this is not the right way to pick the uri, this should be platform dependent
    title: webviewInfo.title,
  });

  const disposables: vscode.Disposable[] = [];

  // FIXME: we should have a mechanism to restore webview state because VS Code prefers to destroy the web pages when they are not visible (the `retainContextWhenHidden` should be false)
  disposables.push(
    vscode.window.registerWebviewViewProvider(
      viewId,
      withThemeHandler(controller, themePublisher),
      {
        webviewOptions: { retainContextWhenHidden: true },
      },
    ),
  );

  disposables.push(
    vscode.commands.registerCommand(`${viewId}.show`, async () => {
      await controller.show();
    }),
  );

  return new vscode.Disposable(() => disposables.forEach(x => x.dispose()));
};

export const setupWebviews = async (
  provider: WebviewInfoProvider,
  themePublisher: WebviewThemePublisher,
): Promise<vscode.Disposable> => {
  const allInfos = await provider.getWebviewInfos();
  const fixedWebviewInfos = allInfos.filter(i => FIXED_WEBVIEW_IDS.includes(i.id));
  const disposables = await Promise.all(
    fixedWebviewInfos.map(webviewInfo => setupWebview(webviewInfo, themePublisher)),
  );
  return new vscode.Disposable(() => disposables.forEach(x => x.dispose()));
};
