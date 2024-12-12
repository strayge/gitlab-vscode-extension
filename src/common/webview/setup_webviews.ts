import * as vscode from 'vscode';
import {
  DUO_CHAT_WEBVIEW_ID,
  DUO_WORKFLOW_WEBVIEW_ID,
  SECURITY_VULNS_WEBVIEW_ID,
} from '../constants';
import { LsWebviewController } from './ls_webview_controller';
import { WebviewInfo } from './webview_info_provider';
import { WebviewThemePublisher } from './theme/types';
import { createThemeHandlerMiddleware } from './theme/create_theme_handler_middleware';
import { createInitialStateMiddleware } from './theme/create_initial_state_middleware';
import { getWebviewContent } from './get_ls_webview_content';
import { applyMiddleware } from './middleware';
import { WebviewMessageRegistry } from './message_handlers/webview_message_registry';
import { registerDuoChatHandlers } from './duo_chat/duo_chat_handlers';
import { WebviewManager } from './webview_manager';
import { WebviewNotificationHandlersRegistrar } from './message_handlers/types';

// webviews that show in the VS Code panels, sidebar or other custom views (like activity bar)
const PANEL_WEBVIEW_IDS = [DUO_CHAT_WEBVIEW_ID];

// webviews in the editor area (i.e. tabs)
const EDITOR_WEBVIEW_IDS = [DUO_WORKFLOW_WEBVIEW_ID, SECURITY_VULNS_WEBVIEW_ID];

// custom settings for webviews in the editor area
const EDITOR_WEBVIEW_SETTINGS: { [webviewId: string]: { viewColumn: vscode.ViewColumn } } = {
  [SECURITY_VULNS_WEBVIEW_ID]: {
    viewColumn: vscode.ViewColumn.Beside,
  },
};

const setupEditorWebview = async (
  webviewInfo: WebviewInfo,
  themePublisher: WebviewThemePublisher,
): Promise<vscode.Disposable> => {
  const viewId = `gl.webview.${webviewInfo.id}`;

  const disposables: vscode.Disposable[] = [];

  disposables.push(
    vscode.commands.registerCommand(
      `${viewId}.show`,
      async (initialState?: Record<string, unknown>) => {
        const panel = vscode.window.createWebviewPanel(
          webviewInfo.id,
          webviewInfo.title,
          {
            viewColumn:
              EDITOR_WEBVIEW_SETTINGS?.[webviewInfo.id]?.viewColumn ?? vscode.ViewColumn.One,
            preserveFocus: true,
          },
          {
            enableScripts: true,
            retainContextWhenHidden: true,
          },
        );

        panel.webview.html = getWebviewContent(new URL(webviewInfo.uris[0]), webviewInfo.title); // FIXME this is not the right way to pick the uri, this should be platform dependent

        const middlewares = [
          createThemeHandlerMiddleware(themePublisher),
          createInitialStateMiddleware(themePublisher, initialState),
        ];

        applyMiddleware(panel, middlewares);
        return panel;
      },
    ),
  );

  return new vscode.Disposable(() => disposables.forEach(x => x.dispose()));
};

const setupPanelWebview = async (
  webviewInfo: WebviewInfo,
  themePublisher: WebviewThemePublisher,
): Promise<vscode.Disposable> => {
  const viewId = `gl.webview.${webviewInfo.id}`;

  const middlewares = [createThemeHandlerMiddleware(themePublisher)];

  const controller = new LsWebviewController({
    viewId,
    url: new URL(webviewInfo.uris[0]), // FIXME this is not the right way to pick the uri, this should be platform dependent
    title: webviewInfo.title,
    middlewares,
  });

  const disposables: vscode.Disposable[] = [];

  // FIXME: we should have a mechanism to restore webview state because VS Code prefers to destroy the web pages when they are not visible (the `retainContextWhenHidden` should be false)
  disposables.push(
    vscode.window.registerWebviewViewProvider(viewId, controller, {
      webviewOptions: { retainContextWhenHidden: true },
    }),
  );

  disposables.push(
    vscode.commands.registerCommand(`${viewId}.show`, async () => {
      await controller.show();
    }),
  );

  return new vscode.Disposable(() => disposables.forEach(x => x.dispose()));
};

let webviewMessageRegistry: WebviewMessageRegistry;

export const setWebviewMessageRegistrySingleton = (registry: WebviewMessageRegistry) => {
  webviewMessageRegistry = registry;
};

const registerWebviewMessageHandlers = (registrar: WebviewNotificationHandlersRegistrar) => {
  const registry = new WebviewMessageRegistry();
  setWebviewMessageRegistrySingleton(registry);

  registrar.registerWebviewNotificationHandlers();

  registerDuoChatHandlers(registry);
};

export const setupWebviews = async (webviewManager: WebviewManager): Promise<vscode.Disposable> => {
  const allInfos = await webviewManager.getWebviewInfos();
  const panelWebviewInfos = allInfos.filter(i => PANEL_WEBVIEW_IDS.includes(i.id));
  const editorWebviewInfos = allInfos.filter(i => EDITOR_WEBVIEW_IDS.includes(i.id));
  const disposables = await Promise.all([
    ...panelWebviewInfos.map(webviewInfo => setupPanelWebview(webviewInfo, webviewManager)),
    ...editorWebviewInfos.map(webviewInfo => setupEditorWebview(webviewInfo, webviewManager)),
  ]);

  registerWebviewMessageHandlers(webviewManager);

  return new vscode.Disposable(() => disposables.forEach(x => x.dispose()));
};

/* @deprecated Try to pass in the WebviewMessageRegistry in the constructor rather than using this singleton */
export const getWebviewMessageRegistrySingleton = () => {
  if (!webviewMessageRegistry)
    throw new Error('Webview message registry has not been initialized.');

  return webviewMessageRegistry;
};
