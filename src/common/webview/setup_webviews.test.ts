import * as vscode from 'vscode';
import {
  DUO_CHAT_WEBVIEW_ID,
  DUO_WORKFLOW_WEBVIEW_ID,
  SECURITY_VULNS_WEBVIEW_ID,
} from '../constants';
import { setupWebviews } from './setup_webviews';
import { WebviewInfoProvider } from './webview_info_provider';
import { WebviewThemePublisher } from './theme/types';
import { LsWebviewController } from './ls_webview_controller';
import { getWebviewContent } from './get_ls_webview_content';
import { applyMiddleware } from './middleware';
import { createThemeHandlerMiddleware } from './theme/create_theme_handler_middleware';
import { createInitialStateMiddleware } from './theme/create_initial_state_middleware';

jest.mock('./middleware');
jest.mock('./get_ls_webview_content');
jest.mock('./theme/create_theme_handler_middleware');
jest.mock('./theme/create_initial_state_middleware');
jest.mock('./ls_webview_controller');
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
  let mockProvider: WebviewInfoProvider;
  let mockThemePublisher: WebviewThemePublisher;
  let webview: vscode.Webview;
  let panel: vscode.WebviewPanel;

  beforeEach(() => {
    jest.clearAllMocks();

    mockProvider = {
      getWebviewInfos: jest.fn().mockResolvedValue([]),
    };
    mockThemePublisher = {
      publishWebviewTheme: jest.fn(),
      setDuoWorkflowInitialState: jest.fn(),
    };

    webview = {} as vscode.Webview;
    panel = {
      webview,
    } as vscode.WebviewPanel;
    vscode.window.createWebviewPanel = jest.fn().mockReturnValue(panel);
  });

  describe('for the panel webviews', () => {
    it('should setup panel webviews correctly', async () => {
      mockProvider.getWebviewInfos = jest.fn().mockResolvedValue([
        {
          id: DUO_CHAT_WEBVIEW_ID,
          title: 'Duo Chat',
          uris: ['https://example.com/duo-chat'],
        },
      ]);

      const disposable = await setupWebviews(mockProvider, mockThemePublisher);

      expect(vscode.window.registerWebviewViewProvider).toHaveBeenCalledTimes(1);
      expect(vscode.commands.registerCommand).toHaveBeenCalledTimes(1);
      expect(LsWebviewController).toHaveBeenCalledTimes(1);
      expect(disposable).toBeDefined();
    });

    it('should create show command for panel webviews', async () => {
      mockProvider.getWebviewInfos = jest.fn().mockResolvedValue([
        {
          id: DUO_CHAT_WEBVIEW_ID,
          title: 'Duo Chat',
          uris: ['https://example.com/duo-chat'],
        },
      ]);

      await setupWebviews(mockProvider, mockThemePublisher);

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
      mockProvider.getWebviewInfos = jest.fn().mockResolvedValue([editorWebviewInfo]);

      await setupWebviews(mockProvider, mockThemePublisher);

      const [, handler] = jest.mocked(vscode.commands.registerCommand).mock.calls[0];
      showCommandHandler = handler;
    });

    it('should register the correct command', async () => {
      mockProvider.getWebviewInfos = jest.fn().mockResolvedValue([editorWebviewInfo]);

      const disposable = await setupWebviews(mockProvider, mockThemePublisher);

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
      );
      expect(webview.options).toEqual({ enableScripts: true });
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

      expect(createThemeHandlerMiddleware).toHaveBeenCalledWith(mockThemePublisher);
      expect(createInitialStateMiddleware).toHaveBeenCalledWith(mockThemePublisher, undefined);
      expect(applyMiddleware).toHaveBeenCalledWith(panel, expect.any(Array));
    });

    it('should handle initial state correctly', async () => {
      const initialState = { foo: 'bar' };
      await showCommandHandler(initialState);

      expect(createInitialStateMiddleware).toHaveBeenCalledWith(mockThemePublisher, initialState);
    });

    it('should return a disposable', async () => {
      const result = await setupWebviews(mockProvider, mockThemePublisher);

      expect(result).toBeInstanceOf(vscode.Disposable);
    });
  });

  it('should correctly setup both panel and editor webviews when there are both', async () => {
    mockProvider.getWebviewInfos = jest.fn().mockResolvedValue([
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

    const disposable = await setupWebviews(mockProvider, mockThemePublisher);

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
    mockProvider.getWebviewInfos = jest.fn().mockResolvedValue([]);

    const disposable = await setupWebviews(mockProvider, mockThemePublisher);

    expect(vscode.window.registerWebviewViewProvider).not.toHaveBeenCalled();
    expect(vscode.commands.registerCommand).not.toHaveBeenCalled();
    expect(LsWebviewController).not.toHaveBeenCalled();
    expect(disposable).toBeDefined();
  });

  it('should handle custom settings for webview', async () => {
    mockProvider.getWebviewInfos = jest.fn().mockResolvedValue([
      {
        id: SECURITY_VULNS_WEBVIEW_ID,
        title: 'GitLab SAST Remote Scanner',
        uris: ['https://example.com/security-vuln-details'],
      },
    ]);
    await setupWebviews(mockProvider, mockThemePublisher);
    const showCommandHandler = (vscode.commands.registerCommand as jest.Mock).mock.calls[0][1];
    await showCommandHandler();
    expect(vscode.window.createWebviewPanel).toHaveBeenCalledWith(
      SECURITY_VULNS_WEBVIEW_ID,
      'GitLab SAST Remote Scanner',
      {
        viewColumn: vscode.ViewColumn.Beside,
        preserveFocus: true,
      },
    );
  });

  it('should create webview panel when show command is executed for editor webviews', async () => {
    const htmlContent = '<h1>Foo Bar</h1>';
    jest.mocked(getWebviewContent).mockReturnValue(htmlContent);

    mockProvider.getWebviewInfos = jest.fn().mockResolvedValue([
      {
        id: DUO_WORKFLOW_WEBVIEW_ID,
        title: 'Duo Workflow',
        uris: ['https://example.com/duo-workflow'],
      },
    ]);

    await setupWebviews(mockProvider, mockThemePublisher);

    const showCommandHandler = (vscode.commands.registerCommand as jest.Mock).mock.calls[0][1];
    await showCommandHandler();

    expect(vscode.window.createWebviewPanel).toHaveBeenCalledWith(
      DUO_WORKFLOW_WEBVIEW_ID,
      'Duo Workflow',
      {
        viewColumn: vscode.ViewColumn.One,
        preserveFocus: true,
      },
    );
    expect(webview.options).toEqual({
      enableScripts: true,
    });
    expect(webview.html).toBe(htmlContent);
  });
});
