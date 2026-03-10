import * as vscode from 'vscode';
import { REVIEWED_QUERY_KEY } from '../constants';

export const reviewedFileDecorationProvider: vscode.FileDecorationProvider = {
  provideFileDecoration: uri => {
    if (uri.scheme !== 'file') {
      return undefined;
    }

    const params = new URLSearchParams(uri.query);
    if (params.get(REVIEWED_QUERY_KEY) !== 'true') {
      return undefined;
    }

    return {
      color: new vscode.ThemeColor('gitDecoration.ignoredResourceForeground'),
      tooltip: 'Reviewed',
    };
  },
};
