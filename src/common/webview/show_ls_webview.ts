import vscode from 'vscode';
import { WebviewInfo, WebviewInfoProvider } from './webview_info_provider';
import { getWebviewContent } from './get_ls_webview_content';

const openWebview = (info: WebviewInfo) => {
  // FIXME: we should handle restoring webviews so we don't have to pereserve focus
  const panel = vscode.window.createWebviewPanel(info.id, info.title, {
    viewColumn: vscode.ViewColumn.One,
    preserveFocus: true,
  });
  panel.webview.options = {
    enableScripts: true,
  };
  panel.webview.html = getWebviewContent(new URL(info.uris[0]), info.title); // FIXME this is not the right way to pick the uri, this should be platform dependent
};

export const createShowLsWebviewCommand =
  (webviewId: string, provider?: WebviewInfoProvider) => async () => {
    if (!provider) {
      await vscode.window.showInformationMessage(
        `Can't show the ${webviewId} webview, GitLab Language Server is not initialized.`,
      );
      return;
    }

    const infos = await provider.getWebviewInfos();

    const workflowInfo = infos.find(i => i.id === webviewId);

    if (!workflowInfo) {
      await vscode.window.showInformationMessage(
        `Can't show the ${webviewId} webview, GitLab Language Server doesn't provide it.`,
      );
      return;
    }

    openWebview(workflowInfo);
  };
