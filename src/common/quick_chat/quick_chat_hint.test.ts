import * as vscode from 'vscode';
import { createFakePartial } from '../test_utils/create_fake_partial';
import * as constants from '../constants';
import { QuickChatHint } from './quick_chat_hint';

const mockDecorationType = createFakePartial<vscode.TextEditorDecorationType>({
  dispose: jest.fn(),
});

describe('QuickChatHint', () => {
  let mockDecoration: QuickChatHint;
  let mockEvent: vscode.TextEditorSelectionChangeEvent;
  let mockEditor: vscode.TextEditor;
  let mockFileUri: vscode.Uri;
  let mockKeybindingHintDecoration: jest.Mock;

  beforeEach(() => {
    mockFileUri = vscode.Uri.file('test/file.ts');
    mockEditor = createFakePartial<vscode.TextEditor>({
      selection: createFakePartial<vscode.Selection>({ active: new vscode.Position(0, 0) }),
      document: createFakePartial<vscode.TextDocument>({
        lineAt: jest.fn().mockReturnValue({ isEmptyOrWhitespace: true }),
        uri: mockFileUri, // Default to a file URI
      }),
      setDecorations: jest.fn(),
    });
    vscode.window.activeTextEditor = mockEditor;
    vscode.workspace.getConfiguration = jest
      .fn()
      .mockReturnValue({ keybindingHints: { enabled: true } });

    mockKeybindingHintDecoration = jest.fn().mockReturnValue(mockDecorationType);
    (vscode.window.createTextEditorDecorationType as jest.Mock).mockImplementation(
      mockKeybindingHintDecoration,
    );
    mockDecoration = new QuickChatHint();
    mockEvent = createFakePartial<vscode.TextEditorSelectionChangeEvent>({
      textEditor: mockEditor,
    });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('constructor', () => {
    it('creates keybinding hint decoration', () => {
      expect(vscode.window.createTextEditorDecorationType).toHaveBeenCalledWith({
        after: {
          contentText: constants.IS_OSX ? '⌥C Duo Quick Chat' : '(Alt+C) Duo Quick Chat',
          margin: '0 0 0 2ch', // Add left margin
          color: new vscode.ThemeColor('editorHint.foreground'),
          fontStyle: 'normal',
          textDecoration: 'none; filter: opacity(0.34);',
        },
      });
    });
    it.each`
      isOSX    | expectedContentText         | description
      ${false} | ${'(Alt+C) Duo Quick Chat'} | ${'non-macOS'}
      ${true}  | ${'⌥C Duo Quick Chat'}      | ${'macOS'}
    `('should create correct hint for $description', ({ isOSX, expectedContentText }) => {
      jest.mocked(constants).IS_OSX = isOSX;
      mockDecoration = new QuickChatHint();

      expect(mockKeybindingHintDecoration).toHaveBeenCalledWith({
        after: {
          contentText: expectedContentText,
          margin: '0 0 0 2ch',
          color: new vscode.ThemeColor('editorHint.foreground'),
          fontStyle: 'normal',
          textDecoration: 'none; filter: opacity(0.34);',
        },
      });
    });
  });

  describe('updateKeybindingHint', () => {
    beforeEach(() => {
      mockDecoration.resetKeybindingHint = jest.fn();
    });

    it('does not show hint when disabled', () => {
      vscode.workspace.getConfiguration = jest
        .fn()
        .mockReturnValueOnce({ keybindingHints: { enabled: false } });

      mockDecoration.onConfigChange();
      mockDecoration.updateKeybindingHint(mockEvent);

      expect(mockDecoration.resetKeybindingHint).toHaveBeenCalled();

      expect(mockEditor.setDecorations).not.toHaveBeenCalledWith(
        mockDecorationType,
        expect.arrayContaining([expect.any(vscode.Range)]),
      );
    });

    it('does not show hint on non-empty lines', async () => {
      mockEditor.document.lineAt = jest.fn().mockReturnValue({ isEmptyOrWhitespace: false });
      mockDecoration.updateKeybindingHint(mockEvent);

      expect(mockDecoration.resetKeybindingHint).toHaveBeenCalled();
      expect(mockEditor.setDecorations).not.toHaveBeenCalledWith(
        mockDecorationType,
        expect.arrayContaining([expect.any(vscode.Range)]),
      );
    });

    it('does not show hint for non-file documents', async () => {
      mockEditor = createFakePartial<vscode.TextEditor>({
        selection: createFakePartial<vscode.Selection>({ active: new vscode.Position(0, 0) }),
        document: createFakePartial<vscode.TextDocument>({
          lineAt: jest.fn().mockReturnValue({ isEmptyOrWhitespace: true }),
          uri: vscode.Uri.parse('output:test'), // Create a non-file URI
        }),
        setDecorations: jest.fn(),
      });
      mockDecoration.updateKeybindingHint(mockEvent);

      expect(mockDecoration.resetKeybindingHint).toHaveBeenCalled();
      expect(mockEditor.setDecorations).not.toHaveBeenCalledWith(
        mockDecorationType,
        expect.arrayContaining([expect.any(vscode.Range)]),
      );
    });
  });

  describe('reset decorations', () => {
    it('resetKeybindingHint', () => {
      mockDecoration.resetKeybindingHint(mockEditor);
      expect(mockEditor.setDecorations).toHaveBeenCalledWith(mockDecorationType, []);
    });
  });
});
