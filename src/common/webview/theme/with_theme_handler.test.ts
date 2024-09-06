import * as vscode from 'vscode';
import { createFakePartial } from '../../test_utils/create_fake_partial';
import { createActiveColorThemeChangeTrigger } from '../../test_utils/vscode_fakes';
import { withThemeHandler, WEBVIEW_THEME_CHANGED_MESSAGE_TYPE } from './with_theme_handler';
import { WebviewThemePublisher } from './types';
import withThemeHandlerHtml from './with_theme_handler.template.html';

describe('withWebviewTheme', () => {
  let mockProvider: vscode.WebviewViewProvider;
  let mockThemePublisher: WebviewThemePublisher;

  let mockWebview: vscode.Webview;
  let mockWebviewView: vscode.WebviewView;

  let mockContext: vscode.WebviewViewResolveContext;
  let mockToken: vscode.CancellationToken;

  beforeEach(() => {
    mockProvider = { resolveWebviewView: jest.fn().mockResolvedValue(undefined) };

    mockThemePublisher = { publishWebviewTheme: jest.fn().mockResolvedValue(undefined) };

    mockWebview = createFakePartial<vscode.Webview>({
      onDidReceiveMessage: jest.fn(),
      postMessage: jest.fn(),
      html: '<!doctype html><html><head></head><body></body></html>',
    });

    mockWebviewView = createFakePartial<vscode.WebviewView>({
      webview: mockWebview,
      onDidDispose: jest.fn(),
    });
  });

  it('resolves webview and sets up listeners correctly', async () => {
    const wrappedProvider = withThemeHandler(mockProvider, mockThemePublisher);
    await wrappedProvider.resolveWebviewView(mockWebviewView, mockContext, mockToken);

    expect(mockProvider.resolveWebviewView).toHaveBeenCalledWith(
      mockWebviewView,
      mockContext,
      mockToken,
    );

    expect(mockWebviewView.webview.html).toContain(withThemeHandlerHtml);
    expect(mockWebviewView.webview.onDidReceiveMessage).toHaveBeenCalledTimes(1);
  });

  it('publishes theme when theme change message is received', async () => {
    const wrappedProvider = withThemeHandler(mockProvider, mockThemePublisher);

    await wrappedProvider.resolveWebviewView(mockWebviewView, mockContext, mockToken);

    const messageListener = (mockWebviewView.webview.onDidReceiveMessage as jest.Mock).mock
      .calls[0][0];

    const themeMessage = {
      type: WEBVIEW_THEME_CHANGED_MESSAGE_TYPE,
      cssVariables: { '--color-bg': '#fff' },
    };

    await messageListener(themeMessage);

    expect(mockThemePublisher.publishWebviewTheme).toHaveBeenCalledWith({
      styles: themeMessage.cssVariables,
    });
  });

  it('posts theme change message on active color theme change', async () => {
    const themeChange = createActiveColorThemeChangeTrigger();
    const wrappedProvider = withThemeHandler(mockProvider, mockThemePublisher);
    await wrappedProvider.resolveWebviewView(mockWebviewView, mockContext, mockToken);

    await themeChange({
      kind: 1,
    });

    // Verify that postMessage was called with the correct message type
    expect(mockWebviewView.webview.postMessage).toHaveBeenCalledWith({
      type: WEBVIEW_THEME_CHANGED_MESSAGE_TYPE,
    });
  });
});
