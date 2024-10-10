import vscode from 'vscode';
import { GitLabPlatformManagerForChat } from '../chat/get_platform_manager_for_chat';
import { AIContextManager } from '../chat/ai_context_manager';
import { createFakePartial } from '../test_utils/create_fake_partial';
import { GitLabChatApi } from '../chat/gitlab_chat_api';
import { QuickChat } from './quick_chat';
import * as utils from './utils';
import { COMMENT_CONTROLLER_ID, generateThreadLabel } from './utils';

jest.mock('../chat/gitlab_chat_api');

const mockCommentController = createFakePartial<vscode.CommentController>({
  createCommentThread: jest.fn(),
});

jest.mock('./utils', () => {
  const originalModule = jest.requireActual('./utils');
  const mockModule = jest.createMockFromModule<typeof originalModule>('./utils');

  return {
    ...mockModule,
    MarkdownProcessorPipeline: jest.fn().mockImplementation(() => ({
      process: jest.fn(md => md),
    })),
    createCommentController: jest.fn(() => mockCommentController),
    generateThreadLabel: jest.fn(() => 'Duo Quick Chat'),
  };
});

describe('QuickChat', () => {
  let quickChat: QuickChat;
  let mockManager: GitLabPlatformManagerForChat;
  let mockApi: jest.Mocked<GitLabChatApi>;

  let mockThread: vscode.CommentThread;
  let mockAiContextManager: AIContextManager;

  beforeEach(() => {
    mockManager = createFakePartial<GitLabPlatformManagerForChat>({
      getProjectGqlId: jest.fn().mockResolvedValue('mock-project-id'),
      getGitLabPlatform: jest.fn().mockResolvedValue(undefined),
      getGitLabEnvironment: jest.fn().mockResolvedValue(undefined),
    });

    mockApi = {
      cleanChat: jest.fn().mockResolvedValue({}),
      subscribeToUpdates: jest.fn(),
      processNewUserPrompt: jest.fn(),
    } as unknown as jest.Mocked<GitLabChatApi>;

    (GitLabChatApi as jest.MockedClass<typeof GitLabChatApi>).mockImplementation(() => mockApi);

    mockThread = createFakePartial<vscode.CommentThread>({ comments: [] });
    mockAiContextManager = createFakePartial<AIContextManager>({});

    quickChat = new QuickChat(mockManager, mockAiContextManager);
  });

  describe('show', () => {
    it('creates a new comment thread when an editor is active', async () => {
      const mockUri = vscode.Uri.file('/path/to/file.ts');
      const mockPosition = new vscode.Position(0, 0);
      const mockRange = new vscode.Range(mockPosition, mockPosition);
      const mockEditor = createFakePartial<vscode.TextEditor>({
        document: { uri: mockUri },
        selection: mockRange,
      });
      (vscode.window.activeTextEditor as unknown) = mockEditor;

      (mockCommentController.createCommentThread as jest.Mock).mockReturnValue(mockThread);

      await quickChat.show();

      expect(mockApi.cleanChat).toHaveBeenCalled();
      expect(utils.setLoadingContext).toHaveBeenCalledWith(false);
      expect(mockCommentController.createCommentThread).toHaveBeenCalledWith(
        mockUri,
        mockRange,
        [],
      );
      expect(mockThread.collapsibleState).toBe(vscode.CommentThreadCollapsibleState.Expanded);
      expect(mockThread.label).toBe('Duo Quick Chat');
    });

    it('does nothing when no editor is active', async () => {
      (vscode.window.activeTextEditor as unknown) = undefined;

      await quickChat.show();

      expect(mockApi.cleanChat).not.toHaveBeenCalled();
    });
  });

  describe('send', () => {
    let mockReply: vscode.CommentReply;
    let updateHandler: jest.Mock;

    beforeEach(() => {
      mockReply = createFakePartial<vscode.CommentReply>({
        thread: mockThread,
        text: 'Test question',
      });

      updateHandler = jest.fn();
      mockApi.subscribeToUpdates.mockImplementation(handler => {
        updateHandler.mockImplementation(handler);
        return Promise.resolve();
      });

      (utils.createComment as jest.Mock).mockImplementation(text => ({ body: text }));
    });

    it('handles full response correctly', async () => {
      const responseText = 'Full response text';
      await quickChat.send(mockReply);
      await updateHandler({ content: responseText });

      expect(mockThread.comments[2].body).toEqual(expect.objectContaining({ value: responseText }));
    });

    it('handles chunked responses correctly', async () => {
      const mockAppendMarkdown = jest.fn();
      const mockMarkdown = {
        appendMarkdown: mockAppendMarkdown,
        value: '',
      };
      (vscode.MarkdownString as jest.Mock) = jest.fn(() => mockMarkdown);

      await quickChat.send(mockReply);
      await updateHandler({ chunkId: 1, content: 'Chunk 1 ' });
      await updateHandler({ chunkId: 2, content: 'Chunk 2 ' });

      expect(mockAppendMarkdown).toHaveBeenNthCalledWith(1, 'Chunk 1 ');
      expect(mockAppendMarkdown).toHaveBeenNthCalledWith(2, 'Chunk 2 ');
    });
  });

  describe('Quick Actions', () => {
    it('registers a completion item provider for quick actions', () => {
      expect(vscode.languages.registerCompletionItemProvider).toHaveBeenCalledWith(
        { scheme: 'comment', pattern: '**' },
        { provideCompletionItems: utils.provideCompletionItems },
        '/',
      );
    });
  });

  describe('unsupported commands', () => {
    const unsupportedCommands = ['/reset', '/clear'];

    it.each(unsupportedCommands)('should not process %s command', async command => {
      const mockReply = createFakePartial<vscode.CommentReply>({ text: command });
      await quickChat.send(mockReply);
      expect(mockApi.processNewUserPrompt).not.toHaveBeenCalled();
    });
  });

  describe('thread label update', () => {
    const triggerTextEditorSelectionChange = (e: vscode.TextEditorSelectionChangeEvent) => {
      jest
        .mocked(vscode.window.onDidChangeTextEditorSelection)
        .mock.calls.forEach(([listener]) => listener(e));
    };

    const mockSelection = createFakePartial<vscode.Selection>({
      start: new vscode.Position(0, 0),
      end: new vscode.Position(0, 0),
    });

    beforeEach(async () => {
      mockThread = createFakePartial<vscode.CommentThread>({ label: 'Original label' });
      const mockEditor = createFakePartial<vscode.TextEditor>({
        selection: mockSelection,
        document: {
          uri: createFakePartial<vscode.Uri>({}),
        },
      });
      (vscode.window.activeTextEditor as unknown) = mockEditor;
      (mockCommentController.createCommentThread as jest.Mock).mockReturnValue(mockThread);
      await quickChat.show();
    });

    it('should update the thread label on selection change', async () => {
      const mockLabel = 'New selection for quick chat';
      jest.mocked(generateThreadLabel).mockReturnValue(mockLabel);

      await triggerTextEditorSelectionChange(
        createFakePartial<vscode.TextEditorSelectionChangeEvent>({
          textEditor: {
            document: {
              uri: {
                scheme: 'file',
                authority: 'other',
              },
            },
            selection: mockSelection,
          },
        }),
      );

      expect(generateThreadLabel).toHaveBeenCalled();
      expect(mockThread.label).toBe(mockLabel);
    });

    it('should not update the label when the thread comment is in focus', () => {
      jest.mocked(generateThreadLabel).mockClear();
      triggerTextEditorSelectionChange(
        createFakePartial<vscode.TextEditorSelectionChangeEvent>({
          textEditor: {
            document: {
              uri: {
                scheme: 'comment',
                authority: COMMENT_CONTROLLER_ID,
              },
            },
            selection: mockSelection,
          },
        }),
      );
      expect(generateThreadLabel).not.toHaveBeenCalled();
    });
  });
});
