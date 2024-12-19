import vscode from 'vscode';
import { WebviewMessageRegistry } from '../message_handlers';
import { DUO_CHAT_WEBVIEW_ID } from '../../constants';
import { getActiveFileContext, GitLabChatFileContext } from '../../chat/gitlab_chat_file_context';
import { createFakePartial } from '../../test_utils/create_fake_partial';
import { USER_COMMANDS } from '../../command_names';
import { registerDuoChatCommands } from './duo_chat_commands';

jest.mock('../../chat/gitlab_chat_file_context');

describe('registerDuoChatCommands', () => {
  let webviewMessageRegistry: WebviewMessageRegistry;
  let sendNotificationMock: jest.Mock;
  let activeFileContext: GitLabChatFileContext;

  beforeEach(() => {
    sendNotificationMock = jest.fn();

    webviewMessageRegistry = createFakePartial<WebviewMessageRegistry>({
      sendNotification: sendNotificationMock,
    });

    jest
      .mocked(vscode.commands.registerCommand)
      .mockReturnValue(createFakePartial<vscode.Disposable>({}));

    activeFileContext = createFakePartial<GitLabChatFileContext>({ fileName: 'test.js' });
    jest.mocked(getActiveFileContext).mockReturnValue(activeFileContext);
  });

  it('registers all Duo chat commands', async () => {
    const commands = [
      USER_COMMANDS.EXPLAIN_SELECTED_CODE,
      USER_COMMANDS.GENERATE_TESTS,
      USER_COMMANDS.REFACTOR_CODE,
      USER_COMMANDS.FIX_CODE,
      USER_COMMANDS.NEW_CHAT_CONVERSATION,
    ];

    await registerDuoChatCommands(webviewMessageRegistry);

    commands.forEach(command => {
      expect(vscode.commands.registerCommand).toHaveBeenCalledWith(command, expect.any(Function));
    });
  });

  it('returns a disposable when registering Duo chat commands', async () => {
    const spy = jest.spyOn(vscode.Disposable, 'from');
    await registerDuoChatCommands(webviewMessageRegistry);
    const callArgs = spy.mock.calls[0];
    expect(callArgs).toHaveLength(5);
    expect(spy).toHaveBeenCalled();
  });

  describe('Running command', () => {
    const testCases = [
      { commandIndex: 0, promptType: 'explainCode', description: 'Explain selected code' },
      { commandIndex: 1, promptType: 'generateTests', description: 'Generate tests' },
      { commandIndex: 2, promptType: 'refactorCode', description: 'Refactor code' },
      { commandIndex: 3, promptType: 'fixCode', description: 'Fix code' },
      { commandIndex: 4, promptType: 'newConversation', description: 'New chat conversation' },
    ];

    test.each(testCases)(
      'sends correct notification when "$description" command is executed',
      async ({ commandIndex, promptType }) => {
        await registerDuoChatCommands(webviewMessageRegistry);
        const callCommand = jest.mocked(vscode.commands.registerCommand).mock.calls[
          commandIndex
        ][1];

        await callCommand();

        expect(sendNotificationMock).toHaveBeenCalledWith(DUO_CHAT_WEBVIEW_ID, 'newPrompt', {
          prompt: promptType,
          fileContext: activeFileContext,
        });
      },
    );
  });
});
