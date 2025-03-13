import vscode, { CommentThreadCollapsibleState } from 'vscode';
import { createFakePartial } from '../test_utils/create_fake_partial';
import * as constants from '../constants';
import { QuickChatDecoration } from './decoration';
import { COMMENT_CONTROLLER_ID } from './utils';

const mockDecorationType = createFakePartial<vscode.TextEditorDecorationType>({
  dispose: jest.fn(),
});

describe('QuickChatDecoration', () => {
  let mockDecoration: QuickChatDecoration;
  let mockExtensionContext: vscode.ExtensionContext;
  let mockEditor: vscode.TextEditor;
  let mockFileUri: vscode.Uri;
  let mockKeybindingHintDecoration: jest.Mock;

  beforeEach(() => {
    mockExtensionContext = createFakePartial<vscode.ExtensionContext>({
      extensionUri: vscode.Uri.file('/foo/bar'),
    });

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
    mockDecoration = new QuickChatDecoration(mockExtensionContext);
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

    it('creates gutter icon decoration', () => {
      expect(vscode.window.createTextEditorDecorationType).toHaveBeenCalledWith({
        gutterIconPath: vscode.Uri.joinPath(
          mockExtensionContext.extensionUri,
          'assets/icons/gitlab-duo-quick-chat.svg',
        ),
      });
    });
    it.each`
      isOSX    | expectedContentText         | description
      ${false} | ${'(Alt+C) Duo Quick Chat'} | ${'non-macOS'}
      ${true}  | ${'⌥C Duo Quick Chat'}      | ${'macOS'}
    `('should create correct hint for $description', ({ isOSX, expectedContentText }) => {
      jest.mocked(constants).IS_OSX = isOSX;
      mockDecoration = new QuickChatDecoration(mockExtensionContext);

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
    let isQuickChatActive = false;
    beforeEach(() => {
      mockDecoration.resetKeybindingHint = jest.fn();
    });

    it('does not show hint when disabled', () => {
      vscode.workspace.getConfiguration = jest
        .fn()
        .mockReturnValueOnce({ keybindingHints: { enabled: false } });

      mockDecoration.onConfigChange();
      mockDecoration.updateKeybindingHint(mockEditor, isQuickChatActive);

      expect(mockDecoration.resetKeybindingHint).toHaveBeenCalled();

      expect(mockEditor.setDecorations).not.toHaveBeenCalledWith(
        mockDecorationType,
        expect.arrayContaining([expect.any(vscode.Range)]),
      );
    });

    it('does not show hint on non-empty lines', async () => {
      mockEditor.document.lineAt = jest.fn().mockReturnValue({ isEmptyOrWhitespace: false });
      mockDecoration.updateKeybindingHint(mockEditor, isQuickChatActive);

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
      mockDecoration.updateKeybindingHint(mockEditor, isQuickChatActive);

      expect(mockDecoration.resetKeybindingHint).toHaveBeenCalled();
      expect(mockEditor.setDecorations).not.toHaveBeenCalledWith(
        mockDecorationType,
        expect.arrayContaining([expect.any(vscode.Range)]),
      );
    });

    it('does not show hint when chat is open', () => {
      isQuickChatActive = true;
      mockDecoration.updateKeybindingHint(mockEditor, isQuickChatActive);
      expect(mockDecoration.resetKeybindingHint).toHaveBeenCalled();
    });
  });

  describe('reset decorations', () => {
    it('resetKeybindingHint', () => {
      mockDecoration.resetKeybindingHint(mockEditor);
      expect(mockEditor.setDecorations).toHaveBeenCalledWith(mockDecorationType, []);
    });

    it('resetGutterIcon', () => {
      mockDecoration.resetGutterIcon(mockEditor);
      expect(mockEditor.setDecorations).toHaveBeenCalledWith(mockDecorationType, []);
    });
  });

  describe('updateGutterIcon', () => {
    let mockGutterIconDecoration: vscode.TextEditorDecorationType;

    beforeEach(() => {
      mockGutterIconDecoration = createFakePartial<vscode.TextEditorDecorationType>({
        dispose: jest.fn(),
      });
      (vscode.window.createTextEditorDecorationType as jest.Mock).mockReturnValue(
        mockGutterIconDecoration,
      );
    });

    it('sets gutter icon decoration at the specified position', () => {
      const position = new vscode.Position(1, 1);

      mockDecoration.updateGutterIcon(mockEditor, position);

      expect(vscode.window.createTextEditorDecorationType).toHaveBeenCalledWith({
        gutterIconPath: vscode.Uri.joinPath(
          vscode.Uri.file('/foo/bar'),
          'assets/icons/gitlab-duo-quick-chat.svg',
        ),
      });
    });
  });

  describe('toggleGutterIcon', () => {
    let mockGutterIconDecoration: vscode.TextEditorDecorationType;

    beforeEach(() => {
      mockGutterIconDecoration = createFakePartial<vscode.TextEditorDecorationType>({
        dispose: jest.fn(),
      });
      (vscode.window.createTextEditorDecorationType as jest.Mock).mockReturnValue(
        mockGutterIconDecoration,
      );
      mockDecoration.resetGutterIcon = jest.fn();
      mockDecoration.updateGutterIcon = jest.fn();
    });

    describe('hides gutter icon', () => {
      it('when thread is collapsed', () => {
        const mockThread = createFakePartial<vscode.CommentThread>({
          comments: [],
          range: new vscode.Range(0, 0, 0, 0),
          uri: mockFileUri,
          collapsibleState: CommentThreadCollapsibleState.Collapsed,
        });
        mockDecoration.toggleGutterIcon(mockThread);

        // icon is disposed
        expect(mockDecoration.resetGutterIcon).toHaveBeenCalled();
        // updateGutterIcon is not called to recreate an icon decoration
        expect(mockDecoration.updateGutterIcon).not.toHaveBeenCalled();
      });

      it('for different documents', () => {
        const mockThread = createFakePartial<vscode.CommentThread>({
          comments: [],
          range: new vscode.Range(0, 0, 0, 0),
          uri: vscode.Uri.file('test/notActiveFile.ts'),
          collapsibleState: CommentThreadCollapsibleState.Expanded,
        });
        mockDecoration.toggleGutterIcon(mockThread);

        // icon is disposed
        expect(mockDecoration.resetGutterIcon).toHaveBeenCalled();
        // updateGutterIcon is not called to recreate an icon decoration
        expect(mockDecoration.updateGutterIcon).not.toHaveBeenCalled();
      });
    });

    describe('shows gutter icon ', () => {
      it('when in comment input', async () => {
        const mockThread = createFakePartial<vscode.CommentThread>({
          comments: [],
          range: new vscode.Range(0, 0, 0, 0),
          uri: mockFileUri,
          collapsibleState: CommentThreadCollapsibleState.Expanded,
        });
        // Create new mock editor with comment input URI
        const commentInputEditor = createFakePartial<vscode.TextEditor>({
          document: {
            uri: createFakePartial<vscode.Uri>({
              authority: COMMENT_CONTROLLER_ID,
              scheme: 'comment',
            }),
          },
          selection: new vscode.Selection(0, 0, 0, 0),
          setDecorations: jest.fn(),
        });

        (vscode.window.visibleTextEditors as unknown) = [mockEditor];
        (vscode.window.activeTextEditor as unknown) = commentInputEditor;

        mockDecoration.toggleGutterIcon(mockThread);

        // icon is disposed
        expect(mockDecoration.resetGutterIcon).toHaveBeenCalled();

        // updateGutterIcon is called with active editor NOT comment input editor
        expect(mockDecoration.updateGutterIcon).toHaveBeenCalledWith(
          mockEditor,
          mockThread.range.end,
        );
      });

      it('when in active editor', () => {
        const mockThread = createFakePartial<vscode.CommentThread>({
          comments: [],
          range: new vscode.Range(0, 0, 0, 0),
          uri: mockFileUri,
          collapsibleState: CommentThreadCollapsibleState.Expanded,
        });
        mockDecoration.toggleGutterIcon(mockThread);
        // icon is disposed
        expect(mockDecoration.resetGutterIcon).toHaveBeenCalled();
        // updateGutterIcon is called to create an icon decoration
        expect(mockDecoration.updateGutterIcon).toHaveBeenCalledWith(
          mockEditor,
          mockThread.range.end,
        );
      });
    });
  });
});
