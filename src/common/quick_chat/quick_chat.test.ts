import vscode from 'vscode';
import { SPECIAL_MESSAGES } from '../chat/constants';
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
      clearChat: jest.fn().mockResolvedValue({}),
      resetChat: jest.fn().mockResolvedValue({}),
      subscribeToUpdates: jest.fn(),
      processNewUserPrompt: jest.fn(),
    } as unknown as jest.Mocked<GitLabChatApi>;

    (GitLabChatApi as jest.MockedClass<typeof GitLabChatApi>).mockImplementation(() => mockApi);

    mockThread = createFakePartial<vscode.CommentThread>({ comments: [] });
    mockAiContextManager = createFakePartial<AIContextManager>({});

    quickChat = new QuickChat(mockManager, mockAiContextManager);
  });

  async function showChatWithEditor() {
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

    return { mockUri, mockPosition, mockRange, mockEditor };
  }

  describe('show', () => {
    it('creates a new comment thread when an editor is active', async () => {
      const { mockUri, mockRange } = await showChatWithEditor();

      expect(mockApi.clearChat).toHaveBeenCalled();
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

      expect(mockApi.clearChat).not.toHaveBeenCalled();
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

      return showChatWithEditor();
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

    it('handles /clear command correctly', async () => {
      mockReply.text = SPECIAL_MESSAGES.CLEAR;
      await quickChat.send(mockReply);

      expect(mockApi.clearChat).toHaveBeenCalled();
      expect(utils.setLoadingContext).toHaveBeenCalledWith(false);
      expect(mockThread.comments).toEqual([]);
    });

    it('handles /reset command correctly', async () => {
      jest
        .mocked(utils.createChatResetComment)
        .mockReturnValue(createFakePartial<vscode.Comment>({ body: 'reset' }));

      mockReply.text = SPECIAL_MESSAGES.RESET;
      await quickChat.send(mockReply);

      expect(mockApi.resetChat).toHaveBeenCalled();
      expect(utils.setLoadingContext).toHaveBeenCalledWith(false);
      expect(mockThread.comments).toContainEqual({ body: 'reset' });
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
