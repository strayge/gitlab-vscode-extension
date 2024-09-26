import vscode from 'vscode';
import { createFakePartial } from '../test_utils/create_fake_partial';
import { createShowLsWebviewCommand } from './show_ls_webview';
import { WebviewInfoProvider } from './webview_info_provider';

describe('createShowLsWebviewCommand', () => {
  it('creates command that opens the right webview', async () => {
    const provider = createFakePartial<WebviewInfoProvider>({
      getWebviewInfos: jest.fn(),
    });
    jest.mocked(provider.getWebviewInfos).mockResolvedValue([
      {
        id: 'test-id',
        title: 'test-title',
        uris: ['http://localhost'],
      },
    ]);
    const panel = createFakePartial<vscode.WebviewPanel>({
      webview: {},
    });
    jest.mocked(vscode.window.createWebviewPanel).mockReturnValue(panel);

    const command = createShowLsWebviewCommand('test-id', provider);
    await command();

    const { html } = panel.webview;
    expect(html).toContain('test-title');
    expect(html).toContain('<iframe id="application" src="http://localhost/">');
  });
});
