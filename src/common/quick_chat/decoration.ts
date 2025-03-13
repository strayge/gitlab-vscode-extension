import vscode from 'vscode';
import { CONFIG_NAMESPACE, IS_OSX } from '../constants';
import { COMMENT_CONTROLLER_ID } from './utils';

export class QuickChatDecoration {
  #keybindingHintDecoration: vscode.TextEditorDecorationType;

  #gutterIconDecoration: vscode.TextEditorDecorationType;

  #isKeybindingHintEnabled: boolean;

  #extensionContext: vscode.ExtensionContext;

  constructor(context: vscode.ExtensionContext) {
    this.#extensionContext = context;
    this.#keybindingHintDecoration = this.#createKeybindingHintDecoration();
    this.#gutterIconDecoration = this.#createGutterIconDecoration(
      this.#extensionContext.extensionUri,
    );
    this.#isKeybindingHintEnabled =
      vscode.workspace.getConfiguration(CONFIG_NAMESPACE)?.keybindingHints?.enabled || false;
  }

  updateKeybindingHint(editor: vscode.TextEditor, shouldHide: boolean) {
    this.resetKeybindingHint(editor);
    const position = editor.selection.active;
    const currentLine = editor.document.lineAt(position.line);
    const isFile = editor.document.uri.scheme === 'file';

    if (
      !this.#isKeybindingHintEnabled ||
      shouldHide ||
      !currentLine?.isEmptyOrWhitespace ||
      !isFile
    )
      return;

    editor.setDecorations(this.#keybindingHintDecoration, [currentLine.range]);
  }

  toggleGutterIcon(thread: vscode.CommentThread | null) {
    this.resetGutterIcon();
    const threadUri = thread?.uri;
    const editor = vscode.window.activeTextEditor;

    const isInCommentInput = editor?.document.uri.authority === COMMENT_CONTROLLER_ID;
    const isCollapsed = thread?.collapsibleState === vscode.CommentThreadCollapsibleState.Collapsed;

    // If we're in comment input, find the editor for the thread's document
    const targetEditor = isInCommentInput
      ? vscode.window.visibleTextEditors.find(e => e.document.uri === threadUri)
      : editor;

    const shouldShowIcon = targetEditor && !isCollapsed && targetEditor.document.uri === threadUri;

    if (!shouldShowIcon || !thread) return;

    this.updateGutterIcon(targetEditor, thread.range.end);
  }

  updateGutterIcon(editor: vscode.TextEditor, iconPosition: vscode.Position) {
    this.resetGutterIcon(editor);

    editor.setDecorations(this.#gutterIconDecoration, [
      {
        range: new vscode.Range(iconPosition, iconPosition),
      },
    ]);
  }

  resetGutterIcon(editor?: vscode.TextEditor) {
    const targetEditor = editor ?? vscode.window.activeTextEditor;
    targetEditor?.setDecorations(this.#gutterIconDecoration, []);
  }

  resetKeybindingHint(editor?: vscode.TextEditor) {
    const targetEditor = editor ?? vscode.window.activeTextEditor;
    if (this.#keybindingHintDecoration)
      targetEditor?.setDecorations(this.#keybindingHintDecoration, []);
  }

  #createKeybindingHintDecoration = () =>
    vscode.window.createTextEditorDecorationType({
      after: {
        contentText: IS_OSX ? '⌥C Duo Quick Chat' : '(Alt+C) Duo Quick Chat',
        margin: '0 0 0 2ch', // Add left margin
        color: new vscode.ThemeColor('editorHint.foreground'),
        fontStyle: 'normal',
        textDecoration: 'none; filter: opacity(0.34);',
      },
    });

  #createGutterIconDecoration = (extensionUri: vscode.Uri): vscode.TextEditorDecorationType =>
    vscode.window.createTextEditorDecorationType({
      gutterIconPath: vscode.Uri.joinPath(extensionUri, 'assets/icons/gitlab-duo-quick-chat.svg'),
    });

  onConfigChange() {
    this.#isKeybindingHintEnabled =
      vscode.workspace.getConfiguration(CONFIG_NAMESPACE)?.keybindingHints?.enabled;
  }

  dispose() {
    this.#keybindingHintDecoration?.dispose();
    this.#gutterIconDecoration?.dispose();
  }
}
