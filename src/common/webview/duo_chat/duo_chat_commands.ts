import vscode from 'vscode';
import { WebviewMessageRegistry } from '../message_handlers';
import { DUO_CHAT_WEBVIEW_ID } from '../../constants';
import { getActiveFileContext } from '../../chat/gitlab_chat_file_context';
import { USER_COMMANDS } from '../../command_names';

type promptType = 'refactorCode' | 'newConversation' | 'generateTests' | 'fixCode' | 'explainCode';

export const registerDuoChatCommands = async (webviewMessageRegistry: WebviewMessageRegistry) => {
  const sendNotificationWithPromptType = async (promptType: promptType) => {
    await webviewMessageRegistry.sendNotification(DUO_CHAT_WEBVIEW_ID, 'newPrompt', {
      prompt: promptType,
      fileContext: getActiveFileContext(),
    });
  };

  return vscode.Disposable.from(
    vscode.commands.registerCommand(USER_COMMANDS.EXPLAIN_SELECTED_CODE, () =>
      sendNotificationWithPromptType('explainCode'),
    ),
    vscode.commands.registerCommand(USER_COMMANDS.GENERATE_TESTS, () =>
      sendNotificationWithPromptType('generateTests'),
    ),
    vscode.commands.registerCommand(USER_COMMANDS.REFACTOR_CODE, () =>
      sendNotificationWithPromptType('refactorCode'),
    ),
    vscode.commands.registerCommand(USER_COMMANDS.FIX_CODE, () =>
      sendNotificationWithPromptType('fixCode'),
    ),
    vscode.commands.registerCommand(USER_COMMANDS.NEW_CHAT_CONVERSATION, () =>
      sendNotificationWithPromptType('newConversation'),
    ),
  );
};
