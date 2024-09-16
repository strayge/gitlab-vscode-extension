import * as vscode from 'vscode';
import { log } from '../log';
import { AiCompletionResponseMessageType } from '../api/graphql/ai_completion_response_channel';
import { GitLabChatRecord } from './gitlab_chat_record';
import { GitLabChatView, ViewEmittedMessage } from './gitlab_chat_view';
import { GitLabChatApi } from './gitlab_chat_api';
import { GitLabPlatformManagerForChat } from './get_platform_manager_for_chat';
import { AIContextCategory, AIContextItem } from './temp_todo_delete_me';
import { submitFeedback } from './utils/submit_feedback';
import { AIContextManager } from './ai_context_manager';

export class GitLabChatController implements vscode.WebviewViewProvider {
  readonly chatHistory: GitLabChatRecord[];

  readonly #canceledPromptRequestIds: string[];

  readonly #view: GitLabChatView;

  readonly #api: GitLabChatApi;

  readonly #manager: GitLabPlatformManagerForChat;

  readonly #aiContextManager: AIContextManager;

  constructor(
    manager: GitLabPlatformManagerForChat,
    context: vscode.ExtensionContext,
    aiContextManager: AIContextManager,
  ) {
    this.chatHistory = [];
    this.#canceledPromptRequestIds = [];
    this.#api = new GitLabChatApi(manager, this.#canceledPromptRequestIds);
    this.#view = new GitLabChatView(context);
    this.#view.onViewMessage(this.viewMessageHandler.bind(this));
    this.#view.onDidBecomeVisible(this.#restoreHistory.bind(this));
    this.#manager = manager;
    this.#aiContextManager = aiContextManager;
  }

  async resolveWebviewView(webviewView: vscode.WebviewView) {
    await this.#view.resolveWebviewView(webviewView);
    await this.#restoreHistory();
  }

  async viewMessageHandler(message: ViewEmittedMessage) {
    switch (message.eventType) {
      case 'newPrompt': {
        const record = GitLabChatRecord.buildWithContext({
          role: 'user',
          content: message.record.content,
        });

        await this.processNewUserRecord(record);
        break;
      }
      case 'cancelPrompt': {
        this.#canceledPromptRequestIds.push(message.canceledPromptRequestId);
        await this.#view.cancelPrompt(this.#canceledPromptRequestIds);
        break;
      }
      case 'trackFeedback': {
        if (message.data) {
          const gitlabEnvironment = await this.#manager.getGitLabEnvironment();

          await submitFeedback({
            didWhat: message.data.didWhat,
            improveWhat: message.data.improveWhat,
            feedbackChoices: message.data.feedbackChoices,
            gitlabEnvironment,
          });
        }

        break;
      }
      case 'insertCodeSnippet': {
        if (message.data && message.data.snippet) {
          if (!vscode.window.activeTextEditor) {
            await vscode.window.showWarningMessage(
              "There's no active editor to insert the snippet into.",
            );
            return;
          }
          await vscode.window.activeTextEditor.insertSnippet(
            new vscode.SnippetString(message.data.snippet),
          );
        }

        break;
      }
      case 'cleanChat':
        try {
          const res = await this.#api.cleanChat();
          if (res.aiAction.errors.length > 0) {
            await vscode.window.showErrorMessage(res.aiAction.errors.join(', '));
          } else {
            // we have to clean the view and reset the user input.
            // Ideally, this should be done by re-fetching messages from API
            // which should return empty array. However, we don't have a way to fetch
            // messages yet. Will be handled aas part of https://gitlab.com/gitlab-org/gitlab-vscode-extension/-/issues/1065
            // Hence for now we handle it on the client
            await this.#view.cleanChat();
            this.chatHistory.length = 0;
          }
        } catch (err) {
          log.error(err.toString());
          await vscode.window.showErrorMessage(err.toString());
        }
        break;
      case 'contextItemSearchQuery': {
        const { category, query } = message.query;
        await this.#searchContextItems(category, query);
        break;
      }
      case 'contextItemAdded': {
        await this.#addContextItem(message.item);
        break;
      }
      case 'contextItemRemoved': {
        await this.#removeContextItem(message.item);
        break;
      }
      default:
        log.warn(`Unhandled chat-webview message`);
        break;
    }
  }

  async showChat() {
    await this.#view.show();
  }

  async processNewUserRecord(record: GitLabChatRecord) {
    if (!record.content) return;

    await this.#view.show();
    await this.#sendNewPrompt(record);

    if (record.errors.length > 0) {
      await vscode.window.showErrorMessage(record.errors[0]);
      return;
    }

    await this.#addToChat(record);

    if (record.type === 'newConversation') return;

    const responseRecord = new GitLabChatRecord({
      role: 'assistant',
      state: 'pending',
      requestId: record.requestId,
    });
    await this.#addToChat(responseRecord);

    try {
      await this.#api.subscribeToUpdates(this.#subscriptionUpdateHandler.bind(this), record.id);
    } catch (err) {
      log.error('Duo Chat: error connecting to cable socket, refreshing feed via https.', err);

      // Fallback if websocket fails or disabled.
      // Used in the Web IDE.
      await Promise.all([this.#refreshRecord(record), this.#refreshRecord(responseRecord)]);
    }
  }

  async #subscriptionUpdateHandler(data: AiCompletionResponseMessageType) {
    const record = this.#findRecord(data);

    if (!record) return;

    record.update({
      chunkId: data.chunkId,
      content: data.content,
      contentHtml: data.contentHtml,
      extras: data.extras,
      timestamp: data.timestamp,
      errors: data.errors,
    });

    record.state = 'ready';
    await this.#view.updateRecord(record);
  }

  async #restoreHistory() {
    if (this.#canceledPromptRequestIds.length) {
      await this.#view.cancelPrompt(this.#canceledPromptRequestIds);
    }

    await this.#refreshContextCategories();
    await this.#refreshCurrentContextItems();

    this.chatHistory.forEach(async record => {
      await this.#view.addRecord(record);
    }, this);
  }

  async #addToChat(record: GitLabChatRecord) {
    this.chatHistory.push(record);
    await this.#view.addRecord(record);
  }

  async #sendNewPrompt(record: GitLabChatRecord) {
    if (!record.content) throw new Error('Trying to send prompt without content.');

    try {
      const actionResponse = await this.#api.processNewUserPrompt(
        record.content,
        record.id,
        record.context?.currentFile,
      );
      record.update(actionResponse.aiAction);
    } catch (err) {
      record.update({ errors: [`API error: ${err.response.errors[0].message}`] });
    }
  }

  async #refreshRecord(record: GitLabChatRecord) {
    if (!record.requestId) {
      throw Error('requestId must be present!');
    }

    const apiResponse = await this.#api.pullAiMessage(record.requestId, record.role);

    if (apiResponse.type !== 'error') {
      record.update({
        content: apiResponse.content,
        contentHtml: apiResponse.contentHtml,
        extras: apiResponse.extras,
        timestamp: apiResponse.timestamp,
      });
    }

    record.update({ errors: apiResponse.errors, state: 'ready' });
    await this.#view.updateRecord(record);
  }

  #findRecord(data: { requestId: string; role: string }) {
    return this.chatHistory.find(
      r => r.requestId === data.requestId && r.role.toLowerCase() === data.role.toLowerCase(),
    );
  }

  async #searchContextItems(category: AIContextCategory, query: string) {
    log.info(`ContextItems: searching ${JSON.stringify({ category, query })}`);
    // TODO actually search: https://gitlab.com/gitlab-org/gitlab-vscode-extension/-/merge_requests/1952

    await new Promise(resolve => {
      setTimeout(resolve, 300);
    }); // fake loading time

    await this.#view.setContextItemSearchResults([]);
  }

  async #refreshContextCategories() {
    log.info(`ContextItems: refreshing categories`);
    // TODO actually get items: https://gitlab.com/gitlab-org/gitlab-vscode-extension/-/merge_requests/1952
    // AiContextManager.getAvailableCategories(): AIContextCategory[];
    await new Promise(resolve => {
      setTimeout(resolve, 10);
    });
    await this.#view.setContextItemCategories([]);
  }

  async #refreshCurrentContextItems() {
    log.info(`ContextItems: refreshing current context item selections`);
    // TODO actually get items: https://gitlab.com/gitlab-org/gitlab-vscode-extension/-/merge_requests/1952
    // AiContextManager.retrieveSelectedContextItemsWithContent: () => Promise<ContextItems[]>;
    await new Promise(resolve => {
      setTimeout(resolve, 10);
    });
    await this.#view.setCurrentContextItems([]);
  }

  async #addContextItem(contextItem: AIContextItem) {
    log.info(`ContextItems: adding context item: ${JSON.stringify({ contextItem })}`);
    // TODO actually add item: https://gitlab.com/gitlab-org/gitlab-vscode-extension/-/merge_requests/1952
    // AiContextManager.addSelectedContextItem: (contextItem: ContextItems) => void;
    await new Promise(resolve => {
      setTimeout(resolve, 10);
    });

    await this.#refreshCurrentContextItems();
  }

  async #removeContextItem(contextItem: AIContextItem) {
    log.info(`ContextItems: removing context item: ${JSON.stringify({ contextItem })}`);
    // TODO actually remove item: https://gitlab.com/gitlab-org/gitlab-vscode-extension/-/merge_requests/1952
    // AiContextManager.removeSelectedContextItem: (contextItem: ContextItems) => void;
    await new Promise(resolve => {
      setTimeout(resolve, 10);
    });

    await this.#refreshCurrentContextItems();
  }
}
