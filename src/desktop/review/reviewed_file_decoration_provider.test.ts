import * as vscode from 'vscode';
import { REVIEWED_QUERY_KEY } from '../constants';
import { reviewedFileDecorationProvider } from './reviewed_file_decoration_provider';

describe('reviewedFileDecorationProvider', () => {
  it('decorates reviewed files', async () => {
    const uri = vscode.Uri.file(`./test?${REVIEWED_QUERY_KEY}=true`);
    const { token } = new vscode.CancellationTokenSource();

    const decoration = await reviewedFileDecorationProvider.provideFileDecoration(uri, token);

    expect(decoration?.tooltip).toBe('Reviewed');
    expect(vscode.ThemeColor).toHaveBeenCalledWith('gitDecoration.ignoredResourceForeground');
  });

  it('does not decorate unreviewed files', async () => {
    const uri = vscode.Uri.file(`./test?${REVIEWED_QUERY_KEY}=false`);
    const { token } = new vscode.CancellationTokenSource();

    const decoration = await reviewedFileDecorationProvider.provideFileDecoration(uri, token);

    expect(decoration).toBeUndefined();
  });

  it('ignores unrelated uris', async () => {
    const uri = vscode.Uri.parse(`gl-review://test/path?${REVIEWED_QUERY_KEY}=true`);
    const { token } = new vscode.CancellationTokenSource();

    const decoration = await reviewedFileDecorationProvider.provideFileDecoration(uri, token);

    expect(decoration).toBeUndefined();
  });
});
