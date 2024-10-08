import vscode from 'vscode';
import { v4 as uuidv4 } from 'uuid';
import { log } from '../log';
import { AiCompletionResponseMessageType } from '../api/graphql/ai_completion_response_channel';
import { GitLabPlatformManagerForChat } from '../chat/get_platform_manager_for_chat';
import { GitLabChatApi, AiActionResponseType } from '../chat/gitlab_chat_api';
import { getActiveFileContext } from '../chat/gitlab_chat_file_context';
import { AIContextManager } from '../chat/ai_context_manager';
import {
  createCommentController,
  createComment,
  createLoaderComment,
  openAndShowDocument,
  setLoadingContext,
  getLastCommentContextValue,
  generatePlaceholderPrompt,
  provideCompletionItems,
  addCopyButtonsToCodeBlocks,
  MarkdownProcessorPipeline,
} from './utils';
import { COMMAND_COPY_CODE_SNIPPET_FROM_QUICK_CHAT } from './constants';

export class QuickChat {
  #api: GitLabChatApi;

  #commentController: vscode.CommentController;

  #response: vscode.MarkdownString | null = null;

  #thread: vscode.CommentThread | null = null;

  #nextExpectedChunkId: number = 1;

  #chunkBuffer: { [id: number]: string | undefined } = {};

  #markdownPipeline = new MarkdownProcessorPipeline([addCopyButtonsToCodeBlocks]);

  constructor(manager: GitLabPlatformManagerForChat, aiContextManager: AIContextManager) {
    this.#api = new GitLabChatApi(manager, [], aiContextManager);
    this.#commentController = createCommentController();

    // Registers a completion item provider for quick actions (e.g. /tests)
    vscode.languages.registerCompletionItemProvider(
      { scheme: 'comment', pattern: '**' },
      { provideCompletionItems },
      '/',
    );
  }

  async show() {
    const editor = vscode.window.activeTextEditor;
    if (!editor) return;

    this.#thread?.dispose();
    this.#api.cleanChat().catch(log.error);
    await setLoadingContext(false);

    const range = new vscode.Range(editor.selection.start, editor.selection.end);
    this.#commentController.options = { prompt: generatePlaceholderPrompt(range) };
    this.#thread = this.#commentController.createCommentThread(editor.document.uri, range, []);
    this.#thread.collapsibleState = vscode.CommentThreadCollapsibleState.Expanded;
    this.#thread.label = 'Duo Quick Chat';
  }

  async send(reply: vscode.CommentReply) {
    if (reply.text === '/reset' || reply.text === '/clear') return; // These commands are not supported in quick chat yet

    this.#nextExpectedChunkId = 1;
    this.#chunkBuffer = {};
    this.#thread = reply.thread;
    this.#thread.comments = [
      ...this.#thread.comments,
      createComment(reply.text, 'user', 'You'),
      createLoaderComment(), // shows 'GitLab Duo Chat is finding an answer' loading message
    ];

    const subscriptionId = uuidv4();
    await setLoadingContext(true); // disables the 'Send' button
    await this.#api.subscribeToUpdates(this.#subscriptionUpdateHandler.bind(this), subscriptionId);
    this.#submitQuestion(reply, subscriptionId).catch(log.error);
  }

  async #submitQuestion(reply: vscode.CommentReply, subId: string): Promise<AiActionResponseType> {
    await openAndShowDocument(reply.thread.uri);
    return this.#api.processNewUserPrompt(reply.text, subId, getActiveFileContext());
  }

  async #subscriptionUpdateHandler(data: AiCompletionResponseMessageType) {
    this.#hideLoaderComment();
    this.#createResponseComment();
    this.#appendResponseComment(data);
    await setLoadingContext(false);
  }

  #hideLoaderComment() {
    if (!this.#thread || getLastCommentContextValue(this.#thread) !== 'loader') return;
    this.#thread.comments = this.#thread.comments.slice(0, -1);
  }

  #createResponseComment() {
    if (!this.#thread || getLastCommentContextValue(this.#thread) === 'response') return;
    this.#response = new vscode.MarkdownString('');
    this.#thread.comments = [
      ...this.#thread.comments,
      createComment(this.#response, 'response', 'Duo'),
    ];
  }

  #appendResponseComment(data: AiCompletionResponseMessageType) {
    if (!this.#thread || !this.#response) return;

    if (data.chunkId) {
      this.#processChunk(data.chunkId, data.content);
    } else {
      this.#processFullResponse(data.content);
    }

    this.#thread.comments = [...this.#thread.comments];
  }

  #processChunk(chunkId: number, content: string) {
    // Chunks may arrive out of order, so we buffer them and process in sequence
    this.#chunkBuffer[chunkId] = content;
    const chunkContent = this.#chunkBuffer[this.#nextExpectedChunkId];
    if (!this.#response || !chunkContent) return;

    this.#response.appendMarkdown(chunkContent);
    this.#chunkBuffer[this.#nextExpectedChunkId] = undefined;
    this.#nextExpectedChunkId++;
  }

  #processFullResponse(content: string) {
    if (!this.#response) return;

    this.#response.isTrusted = { enabledCommands: [COMMAND_COPY_CODE_SNIPPET_FROM_QUICK_CHAT] };
    this.#response.value = this.#markdownPipeline.process(content);
  }
}
