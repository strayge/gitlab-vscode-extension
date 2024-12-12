import * as vscode from 'vscode';
import { log } from '../../log';
import { DUO_CHAT_WEBVIEW_ID } from '../../constants';
import { getActiveFileContext } from '../../chat/gitlab_chat_file_context';
import { WebviewMessageRegistry } from '../message_handlers/webview_message_registry';

interface InsertSnippetParams {
  snippet: string;
}

export const insertCodeSnippet = async (params: InsertSnippetParams | unknown) => {
  const { snippet } = params as InsertSnippetParams;
  if (snippet) {
    if (!vscode.window.activeTextEditor) {
      await vscode.window.showWarningMessage(
        "There's no active editor to insert the snippet into.",
      );
      return;
    }

    await vscode.window.activeTextEditor.insertSnippet(new vscode.SnippetString(snippet));
  }
};

export type MessageType = 'error' | 'warning' | 'info';

interface UserMessageParams {
  message: string;
  type: MessageType;
}

export const showUserMessage = async (params: UserMessageParams | unknown) => {
  const { type, message } = params as UserMessageParams;

  switch (type) {
    case 'error':
      await vscode.window.showErrorMessage(message);
      break;
    case 'warning':
      await vscode.window.showWarningMessage(message);
      break;
    case 'info':
      await vscode.window.showInformationMessage(message);
      break;
    default:
      log.warn(`Unsupported notification type: ${type}`);
  }
};

export const registerDuoChatHandlers = (registry: WebviewMessageRegistry) => {
  registry.registerRequestHandler(
    DUO_CHAT_WEBVIEW_ID,
    'getCurrentFileContext',
    getActiveFileContext,
  );

  registry.registerNotificationHandler(DUO_CHAT_WEBVIEW_ID, 'insertCodeSnippet', insertCodeSnippet);
  registry.registerNotificationHandler(DUO_CHAT_WEBVIEW_ID, 'showMessage', showUserMessage);
};
