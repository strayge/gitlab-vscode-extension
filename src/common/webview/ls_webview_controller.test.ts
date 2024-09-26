import vscode from 'vscode';
import { createFakePartial } from '../test_utils/create_fake_partial';
import { LsWebviewController } from './ls_webview_controller';

describe('LsWebviewController', () => {
  it('resolves webview', async () => {
    const controller = new LsWebviewController({
      viewId: 'id',
      url: new URL('http://localhost'),
      title: 'test-title',
    });

    const webviewView = createFakePartial<vscode.WebviewView>({
      webview: {},
    });

    await controller.resolveWebviewView(webviewView);

    expect(webviewView.title).toBe('test-title');
    expect(webviewView.webview.html).toContain('<iframe id="application" src="http://localhost/">');
  });
});
