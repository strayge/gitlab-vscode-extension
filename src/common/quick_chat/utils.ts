import vscode from 'vscode';

const COMMENT_LOADING_CONTEXT = 'duoCommentLoading';

export const createCommentController = () =>
  vscode.comments.createCommentController('duo-quick-chat', 'Duo Quick Chat');

export const createComment = (
  body: vscode.MarkdownString | string,
  contextValue = '',
  authorName = '',
): vscode.Comment => ({
  body,
  mode: vscode.CommentMode.Preview,
  author: { name: authorName },
  contextValue,
});

export const createLoaderComment = () => {
  const loadingText = new vscode.MarkdownString('<b>GitLab Duo Chat</b> is finding an answer');
  loadingText.supportHtml = true;
  return createComment(loadingText, 'loader');
};

export const openAndShowDocument = async (uri: vscode.Uri) =>
  vscode.window.showTextDocument(await vscode.workspace.openTextDocument(uri));

export const setLoadingContext = (isLoading: boolean) =>
  vscode.commands.executeCommand('setContext', COMMENT_LOADING_CONTEXT, isLoading);

export const getLastCommentContextValue = (thread: vscode.CommentThread | null) =>
  thread?.comments.at(-1)?.contextValue;

export const generatePlaceholderPrompt = (range: vscode.Range) => {
  const startLine = range.start.line + 1;
  const endLine = range.end.line + 1;
  const prefix = 'ask a question or give an instruction';

  if (range.isEmpty) return `${prefix} (select some code to add context)`;
  if (startLine === endLine) return `${prefix} (include line: ${startLine})`;
  return `${prefix} (include lines: ${startLine}-${endLine})`;
};

export const provideCompletionItems = (
  document: vscode.TextDocument,
  position: vscode.Position,
) => {
  const linePrefix = document.lineAt(position).text.substring(0, position.character);
  if (linePrefix.trim() !== '/') return undefined;

  const actions = [
    ['tests', 'Write tests for the selected snippet.'],
    ['refactor', 'Refactor the selected snippet.'],
    ['explain', 'Explain the selected snippet.'],
    ['fix', 'Fix the selected code snippet.'],
  ];

  return actions.map(([label, detail]) => {
    const item = new vscode.CompletionItem(`/${label}`, vscode.CompletionItemKind.Text);
    item.detail = detail;
    item.insertText = label;
    return item;
  });
};
