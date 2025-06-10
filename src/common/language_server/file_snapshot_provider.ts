import * as vscode from 'vscode';
import { log } from '../log';

const getFileContent = async (uri: vscode.Uri): Promise<{ content: string; source: string }> => {
  const openDoc = vscode.workspace.textDocuments.find(doc => doc.uri.toString() === uri.toString());

  if (openDoc) {
    return { content: openDoc.getText(), source: 'open document' };
  }

  const content = await vscode.workspace.fs.readFile(uri);
  return { content: Buffer.from(content).toString('utf8'), source: 'file system' };
};

const toSnapshotUri = (fileUri: vscode.Uri): vscode.Uri => {
  const fileName = fileUri.path.split('/').pop() || 'untitled';
  const fileExtension = fileName.includes('.') ? fileName.substring(fileName.lastIndexOf('.')) : '';

  // Create URI for snapshot content with same file extension for syntax highlighting
  const snapshotFileName = `${fileName.replace(fileExtension, '')}-snapshot${fileExtension}`;
  return vscode.Uri.parse(`${FileSnapshotProvider.SCHEME}:${snapshotFileName}`);
};

export class FileSnapshotProvider implements vscode.TextDocumentContentProvider {
  static readonly SCHEME = 'gitlab-snapshot';

  static readonly CLEANUP_DELAY_MS = 5000;

  #contents = new Map<string, string>();

  provideTextDocumentContent(uri: vscode.Uri): string {
    return this.#contents.get(uri.toString()) || '';
  }

  /** records the content of the file or throws, it returns a Disposable which, when invoked, deletes the file content from the provider */
  async takeSnapshot(fileUri: vscode.Uri): Promise<vscode.Disposable> {
    const fileUriString = fileUri.toString();
    const snapshotUriString = toSnapshotUri(fileUri).toString();

    const { content, source } = await getFileContent(fileUri);

    this.#contents.set(snapshotUriString, content);

    log.debug(`[FileSnapshotProvider] Captured snapshot from ${source}: ${fileUriString}`);
    return {
      dispose: () => {
        log.debug(`[FileSnapshotProvider] Cleared snapshot for: ${fileUriString}`);
        this.#contents.delete(snapshotUriString);
      },
    };
  }

  hasContent(fileUri: vscode.Uri): boolean {
    return this.#contents.has(toSnapshotUri(fileUri).toString());
  }

  getContent(fileUri: vscode.Uri): string {
    return this.#contents.get(toSnapshotUri(fileUri).toString()) || '';
  }

  snapshotUri = toSnapshotUri;
}
