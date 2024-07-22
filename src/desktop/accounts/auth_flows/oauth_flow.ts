import vscode from 'vscode';
import { GITLAB_COM_URL } from '../../../common/constants';
import { Flow } from './flow';

export const createOAuthFlow: () => Flow = () => ({
  title: 'OAuth',

  description: 'Authenticate using OAuth',

  supportsGitLabInstance(url) {
    return url === GITLAB_COM_URL;
  },

  async authenticate(url) {
    if (url !== GITLAB_COM_URL) return undefined;

    const session = await vscode.authentication.getSession('gitlab', ['api'], {
      createIfNone: true,
    });
    await vscode.window.showInformationMessage(`Account ${session.account.label} has been added.`);

    return undefined;
  },
});
