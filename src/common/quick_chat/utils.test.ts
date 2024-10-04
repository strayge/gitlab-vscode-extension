import vscode from 'vscode';
import { createFakePartial } from '../test_utils/create_fake_partial';
import {
  createCommentController,
  createComment,
  createLoaderComment,
  openAndShowDocument,
  setLoadingContext,
  getLastCommentContextValue,
  generatePlaceholderPrompt,
  provideCompletionItems,
} from './utils';

describe('Quick Chat Utils', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('createCommentController', () => {
    it('creates a comment controller with correct parameters', () => {
      const mockCommentController = createFakePartial<vscode.CommentController>({});
      (vscode.comments.createCommentController as jest.Mock).mockReturnValue(mockCommentController);

      const result = createCommentController();

      expect(vscode.comments.createCommentController).toHaveBeenCalledWith(
        'duo-quick-chat',
        'Duo Quick Chat',
      );
      expect(result).toBe(mockCommentController);
    });
  });

  describe('createComment', () => {
    it('creates a comment with default values', () => {
      const body = 'Test comment';
      const comment = createComment(body);
      expect(comment).toEqual({
        body,
        mode: vscode.CommentMode.Preview,
        author: { name: '' },
        contextValue: '',
      });
    });

    it('creates a comment with custom values', () => {
      const body = new vscode.MarkdownString('Test comment');
      const contextValue = 'custom';
      const authorName = 'John Doe';
      const comment = createComment(body, contextValue, authorName);
      expect(comment).toEqual({
        body,
        mode: vscode.CommentMode.Preview,
        author: { name: authorName },
        contextValue,
      });
    });
  });

  describe('createLoaderComment', () => {
    it('creates a loader comment with correct properties', () => {
      const loaderComment = createLoaderComment();
      expect(loaderComment.body).toMatchObject({
        supportHtml: true,
        value: '<b>GitLab Duo Chat</b> is finding an answer',
      });
      expect(loaderComment.contextValue).toBe('loader');
    });
  });

  describe('openAndShowDocument', () => {
    it('opens and show sthe document', async () => {
      const uri = vscode.Uri.file('test/path/to/file.txt');
      const mockEditor = createFakePartial<vscode.TextEditor>({ selection: undefined });

      (vscode.workspace.openTextDocument as jest.Mock).mockResolvedValue('mockDocument');
      (vscode.window.showTextDocument as jest.Mock).mockResolvedValue(mockEditor);

      await openAndShowDocument(uri);

      expect(vscode.workspace.openTextDocument).toHaveBeenCalledWith(uri);
      expect(vscode.window.showTextDocument).toHaveBeenCalledWith('mockDocument');
    });
  });

  describe('setLoadingContext', () => {
    it('executes setContext command with correct parameters', async () => {
      await setLoadingContext(true);
      expect(vscode.commands.executeCommand).toHaveBeenCalledWith(
        'setContext',
        'duoCommentLoading',
        true,
      );
    });
  });

  describe('getLastCommentContextValue', () => {
    it('returns undefined for null thread', () => {
      expect(getLastCommentContextValue(null)).toBeUndefined();
    });

    it('returns context value of last comment in thread', () => {
      const mockThread = createFakePartial<vscode.CommentThread>({
        comments: [
          createComment('first', 'first'),
          createComment('second', 'second'),
          createComment('last', 'last'),
        ],
        uri: vscode.Uri.file('test/uri'),
        range: new vscode.Range(0, 0, 1, 1),
        collapsibleState: vscode.CommentThreadCollapsibleState.Collapsed,
        canReply: true,
        dispose: jest.fn(),
      });

      expect(getLastCommentContextValue(mockThread)).toBe('last');
    });

    it('returns undefined for empty thread', () => {
      const mockThread = createFakePartial<vscode.CommentThread>({
        comments: [],
        uri: vscode.Uri.file('test/uri'),
        range: new vscode.Range(0, 0, 1, 1),
        collapsibleState: vscode.CommentThreadCollapsibleState.Collapsed,
        canReply: true,
        dispose: jest.fn(),
      });

      expect(getLastCommentContextValue(mockThread)).toBeUndefined();
    });
  });

  describe('generatePlaceholderPrompt', () => {
    it('returns correct prompt for empty range', () => {
      const emptyRange = new vscode.Range(0, 0, 0, 0);
      emptyRange.isEmpty = true;

      expect(generatePlaceholderPrompt(emptyRange)).toBe(
        'ask a question or give an instruction (select some code to add context)',
      );
    });

    it('returns correct prompt for single line range', () => {
      const singleLineRange = new vscode.Range(5, 0, 5, 10);
      expect(generatePlaceholderPrompt(singleLineRange)).toBe(
        'ask a question or give an instruction (include line: 6)',
      );
    });

    it('returns correct prompt for multi-line range', () => {
      const multiLineRange = new vscode.Range(10, 0, 15, 5);
      expect(generatePlaceholderPrompt(multiLineRange)).toBe(
        'ask a question or give an instruction (include lines: 11-16)',
      );
    });
  });

  describe('provideCompletionItems', () => {
    const mockPosition = createFakePartial<vscode.Position>({ character: 1 });
    const mockDocument = (text: string) =>
      createFakePartial<vscode.TextDocument>({
        lineAt: jest.fn().mockReturnValue({ text }),
      });

    it('should return undefined if line does not start with "/"', () => {
      const result = provideCompletionItems(mockDocument('some text'), mockPosition);

      expect(result).toBeUndefined();
    });

    it('should return completion items if line starts with "/"', () => {
      const result = provideCompletionItems(mockDocument('/'), mockPosition);
      const kind = vscode.CompletionItemKind.Text;

      const expectedActions = [
        {
          label: '/tests',
          insertText: 'tests',
          detail: 'Write tests for the selected snippet.',
          kind,
        },
        {
          label: '/refactor',
          insertText: 'refactor',
          detail: 'Refactor the selected snippet.',
          kind,
        },
        {
          label: '/explain',
          insertText: 'explain',
          detail: 'Explain the selected snippet.',
          kind,
        },
        {
          label: '/fix',
          insertText: 'fix',
          detail: 'Fix the selected code snippet.',
          kind,
        },
      ];

      expect(result).toEqual(expectedActions);
    });
  });
});
