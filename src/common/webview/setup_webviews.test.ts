import * as vscode from 'vscode';
import {
  DUO_CHAT_WEBVIEW_ID,
  DUO_WORKFLOW_WEBVIEW_ID,
  SECURITY_VULNS_WEBVIEW_ID,
} from '../constants';
import { getWebviewMessageRegistrySingleton, setupWebviews } from './setup_webviews';
import { LsWebviewController } from './ls_webview_controller';
import { getWebviewContent } from './get_ls_webview_content';
import { applyMiddleware } from './middleware';
import { createThemeHandlerMiddleware } from './theme/create_theme_handler_middleware';
import { createInitialStateMiddleware } from './theme/create_initial_state_middleware';
import { WebviewManager } from './webview_manager';
import { WebviewMessageRegistry } from './message_handlers/webview_message_registry';
import { registerDuoChatHandlers } from './duo_chat/duo_chat_handlers';

jest.mock('./middleware');
jest.mock('./get_ls_webview_content');
jest.mock('./theme/create_theme_handler_middleware');
jest.mock('./theme/create_initial_state_middleware');
jest.mock('./ls_webview_controller');
jest.mock('./duo_chat/duo_chat_handlers');

jest.mock('vscode', () => ({
  window: {
    createWebviewPanel: jest.fn(),
    registerWebviewViewProvider: jest.fn(),
  },
  commands: {
    registerCommand: jest.fn(),
  },
  ViewColumn: {
    One: 1,
    Beside: -2,
  },
  Disposable: jest.fn(),
}));

describe('setupWebviews', () => {
  let webviewManager: WebviewManager;
  let webview: vscode.Webview;
  let panel: vscode.WebviewPanel;

  beforeEach(() => {
    jest.clearAllMocks();

    webviewManager = {
      getWebviewInfos: jest.fn().mockResolvedValue([]),
      publishWebviewTheme: jest.fn(),
      setDuoWorkflowInitialState: jest.fn(),
      registerWebviewNotificationHandlers: jest.fn(),
    };

    webview = {} as vscode.Webview;
    panel = {
      webview,
    } as vscode.WebviewPanel;
    vscode.window.createWebviewPanel = jest.fn().mockReturnValue(panel);
  });

  describe('for the panel webviews', () => {
    it('should setup panel webviews correctly', async () => {
      webviewManager.getWebviewInfos = jest.fn().mockResolvedValue([
        {
          id: DUO_CHAT_WEBVIEW_ID,
          title: 'Duo Chat',
          uris: ['https://example.com/duo-chat'],
        },
      ]);

      const disposable = await setupWebviews(webviewManager);

      expect(vscode.window.registerWebviewViewProvider).toHaveBeenCalledTimes(1);
      expect(vscode.commands.registerCommand).toHaveBeenCalledTimes(1);
      expect(LsWebviewController).toHaveBeenCalledTimes(1);
      expect(disposable).toBeDefined();
    });

    it('should create show command for panel webviews', async () => {
      webviewManager.getWebviewInfos = jest.fn().mockResolvedValue([
        {
          id: DUO_CHAT_WEBVIEW_ID,
          title: 'Duo Chat',
          uris: ['https://example.com/duo-chat'],
        },
      ]);

      await setupWebviews(webviewManager);

      expect(vscode.commands.registerCommand).toHaveBeenCalledWith(
        'gl.webview.duo-chat-v2.show',
        expect.any(Function),
      );
    });
  });

  describe('for the editor webviews', () => {
    const editorWebviewInfo = {
      id: DUO_WORKFLOW_WEBVIEW_ID,
      title: 'Duo Workflow',
      uris: ['https://example.com/duo-workflow'],
    };
    let showCommandHandler: (initialState?: Record<string, unknown>) => Promise<void>;

    beforeEach(async () => {
      webviewManager.getWebviewInfos = jest.fn().mockResolvedValue([editorWebviewInfo]);

      await setupWebviews(webviewManager);

      const [, handler] = jest.mocked(vscode.commands.registerCommand).mock.calls[0];
      showCommandHandler = handler;
    });

    it('should register the correct command', async () => {
      webviewManager.getWebviewInfos = jest.fn().mockResolvedValue([editorWebviewInfo]);

      const disposable = await setupWebviews(webviewManager);

      expect(vscode.commands.registerCommand).toHaveBeenCalledWith(
        `gl.webview.${DUO_WORKFLOW_WEBVIEW_ID}.show`,
        expect.any(Function),
      );
      expect(disposable).toBeDefined();
    });

    it('should create webview panel with correct parameters when show command is executed', async () => {
      await showCommandHandler();
      expect(vscode.window.createWebviewPanel).toHaveBeenCalledWith(
        DUO_WORKFLOW_WEBVIEW_ID,
        'Duo Workflow',
        {
          viewColumn: vscode.ViewColumn.One,
          preserveFocus: true,
        },
        {
          enableScripts: true,
          retainContextWhenHidden: true,
        },
      );
    });

    it('should set correct HTML content for the webview', async () => {
      jest.mocked(getWebviewContent).mockReturnValue('<html>Mock Content</html>');

      await showCommandHandler();

      expect(getWebviewContent).toHaveBeenCalledWith(
        new URL('https://example.com/duo-workflow'),
        'Duo Workflow',
      );
      expect(webview.html).toBe('<html>Mock Content</html>');
    });

    it('should apply correct middlewares', async () => {
      await showCommandHandler();

      expect(createThemeHandlerMiddleware).toHaveBeenCalledWith(webviewManager);
      expect(createInitialStateMiddleware).toHaveBeenCalledWith(webviewManager, undefined);
      expect(applyMiddleware).toHaveBeenCalledWith(panel, expect.any(Array));
    });

    it('should handle initial state correctly', async () => {
      const initialState = { foo: 'bar' };
      await showCommandHandler(initialState);

      expect(createInitialStateMiddleware).toHaveBeenCalledWith(webviewManager, initialState);
    });

    it('should return a disposable', async () => {
      const result = await setupWebviews(webviewManager);

      expect(result).toBeInstanceOf(vscode.Disposable);
    });
  });

  it('should correctly setup both panel and editor webviews when there are both', async () => {
    webviewManager.getWebviewInfos = jest.fn().mockResolvedValue([
      {
        id: DUO_CHAT_WEBVIEW_ID,
        title: 'Duo Chat',
        uris: ['https://example.com/duo-chat'],
      },
      {
        id: DUO_WORKFLOW_WEBVIEW_ID,
        title: 'Duo Workflow',
        uris: ['https://example.com/duo-workflow'],
      },
    ]);

    const disposable = await setupWebviews(webviewManager);

    expect(vscode.commands.registerCommand).toHaveBeenCalledTimes(2);
    expect(jest.mocked(vscode.commands.registerCommand).mock.calls).toEqual([
      [`gl.webview.${DUO_CHAT_WEBVIEW_ID}.show`, expect.any(Function)],
      [`gl.webview.${DUO_WORKFLOW_WEBVIEW_ID}.show`, expect.any(Function)],
    ]);
    expect(vscode.window.registerWebviewViewProvider).toHaveBeenCalledTimes(1);
    expect(vscode.window.registerWebviewViewProvider).toHaveBeenCalledWith(
      `gl.webview.${DUO_CHAT_WEBVIEW_ID}`,
      expect.anything(),
      {
        webviewOptions: { retainContextWhenHidden: true },
      },
    );

    expect(LsWebviewController).toHaveBeenCalledTimes(1);
    expect(LsWebviewController).toHaveBeenCalledWith(
      expect.objectContaining({ viewId: `gl.webview.${DUO_CHAT_WEBVIEW_ID}` }),
    );

    expect(disposable).toBeDefined();
  });

  it('should handle empty webview infos', async () => {
    webviewManager.getWebviewInfos = jest.fn().mockResolvedValue([]);

    const disposable = await setupWebviews(webviewManager);

    expect(vscode.window.registerWebviewViewProvider).not.toHaveBeenCalled();
    expect(vscode.commands.registerCommand).not.toHaveBeenCalled();
    expect(LsWebviewController).not.toHaveBeenCalled();
    expect(disposable).toBeDefined();
  });

  it('should handle custom settings for webview', async () => {
    webviewManager.getWebviewInfos = jest.fn().mockResolvedValue([
      {
        id: SECURITY_VULNS_WEBVIEW_ID,
        title: 'GitLab SAST Remote Scanner',
        uris: ['https://example.com/security-vuln-details'],
      },
    ]);
    await setupWebviews(webviewManager);
    const showCommandHandler = (vscode.commands.registerCommand as jest.Mock).mock.calls[0][1];
    await showCommandHandler();
    expect(vscode.window.createWebviewPanel).toHaveBeenCalledWith(
      SECURITY_VULNS_WEBVIEW_ID,
      'GitLab SAST Remote Scanner',
      {
        viewColumn: vscode.ViewColumn.Beside,
        preserveFocus: true,
      },
      {
        enableScripts: true,
        retainContextWhenHidden: true,
      },
    );
  });

  it('should create webview panel when show command is executed for editor webviews', async () => {
    const htmlContent = '<h1>Foo Bar</h1>';
    jest.mocked(getWebviewContent).mockReturnValue(htmlContent);

    webviewManager.getWebviewInfos = jest.fn().mockResolvedValue([
      {
        id: DUO_WORKFLOW_WEBVIEW_ID,
        title: 'Duo Workflow',
        uris: ['https://example.com/duo-workflow'],
      },
    ]);

    await setupWebviews(webviewManager);

    const showCommandHandler = (vscode.commands.registerCommand as jest.Mock).mock.calls[0][1];
    await showCommandHandler();

    expect(vscode.window.createWebviewPanel).toHaveBeenCalledWith(
      DUO_WORKFLOW_WEBVIEW_ID,
      'Duo Workflow',
      {
        viewColumn: vscode.ViewColumn.One,
        preserveFocus: true,
      },
      { enableScripts: true, retainContextWhenHidden: true },
    );
    expect(webview.html).toBe(htmlContent);
  });

  describe('should setup webview message handlers', () => {
    beforeEach(async () => {
      await setupWebviews(webviewManager);
    });

    it('should create webview message registry', () => {
      expect(getWebviewMessageRegistrySingleton()).toBeInstanceOf(WebviewMessageRegistry);
    });

    it('should register generic webview notitication handlers ', () => {
      expect(webviewManager.registerWebviewNotificationHandlers).toHaveBeenCalled();
    });

    describe('should register feature-specific handlers', () => {
      it('should register Duo chat messages in the registry', () => {
        const registry = getWebviewMessageRegistrySingleton();
        expect(registerDuoChatHandlers).toHaveBeenCalledWith(registry);
      });
    });
  });
});
