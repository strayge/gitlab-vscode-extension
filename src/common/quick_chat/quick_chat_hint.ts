import vscode from 'vscode';
import { CONFIG_NAMESPACE, IS_OSX } from '../constants';

export class QuickChatHint {
  #keybindingHintDecoration: vscode.TextEditorDecorationType;

  #isKeybindingHintEnabled: boolean;

  constructor() {
    this.#keybindingHintDecoration = this.#createKeybindingHintDecoration();
    this.#isKeybindingHintEnabled =
      vscode.workspace.getConfiguration(CONFIG_NAMESPACE)?.keybindingHints?.enabled || false;
  }

  updateKeybindingHint(event: vscode.TextEditorSelectionChangeEvent) {
    this.resetKeybindingHint(event.textEditor);
    const position = event.textEditor.selection.active;
    const currentLine = event.textEditor.document.lineAt(position.line);
    const isFile = event.textEditor.document.uri.scheme === 'file';

    if (!this.#isKeybindingHintEnabled || !currentLine?.isEmptyOrWhitespace || !isFile) return;

    event.textEditor.setDecorations(this.#keybindingHintDecoration, [currentLine.range]);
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

  onConfigChange() {
    this.#isKeybindingHintEnabled =
      vscode.workspace.getConfiguration(CONFIG_NAMESPACE)?.keybindingHints?.enabled;
  }

  dispose() {
    this.#keybindingHintDecoration?.dispose();
  }
}
