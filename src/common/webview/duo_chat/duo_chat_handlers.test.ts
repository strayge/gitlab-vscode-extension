import * as vscode from 'vscode';
import { DUO_CHAT_WEBVIEW_ID } from '../../constants';
import { WebviewMessageRegistry } from '../message_handlers/webview_message_registry';
import { createFakePartial } from '../../test_utils/create_fake_partial';
import { registerDuoChatHandlers, showUserMessage, MessageType } from './duo_chat_handlers';
import { LSDuoChatWebviewController } from './duo_chat_controller';

jest.mock('../setup_webviews');

describe('registerDuoChatHandlers', () => {
  let mockRegistry: WebviewMessageRegistry;
  const chatController = createFakePartial<LSDuoChatWebviewController>({});

  beforeEach(() => {
    mockRegistry = createFakePartial<WebviewMessageRegistry>({
      onRequest: jest.fn(),
      onNotification: jest.fn(),
    });

    registerDuoChatHandlers(mockRegistry, chatController);
  });

  const notificationHandlers = [
    'insertCodeSnippet',
    'copyCodeSnippet',
    'appReady',
    'focusChange',
    'showMessage',
  ];

  it('should register a request handler for `getCurrentFileContext` request', () => {
    expect(mockRegistry.onRequest).toHaveBeenCalledWith(
      DUO_CHAT_WEBVIEW_ID,
      'getCurrentFileContext',
      expect.any(Function),
    );
  });

  notificationHandlers.forEach(handler => {
    it(`should register a handler for \`${handler}\` notification`, () => {
      expect(mockRegistry.onNotification).toHaveBeenCalledWith(
        DUO_CHAT_WEBVIEW_ID,
        handler,
        expect.any(Function),
      );
    });
  });
  type ShowMessageMethod = 'showInformationMessage' | 'showWarningMessage' | 'showErrorMessage';

  describe('showUserMessage', () => {
    it.each`
      messageType  | expectedMethod
      ${'info'}    | ${'showInformationMessage'}
      ${'warning'} | ${'showWarningMessage'}
      ${'error'}   | ${'showErrorMessage'}
    `(
      'when messageType is "$messageType" calls "vscode.window.$expectedMethod"',
      async ({
        messageType,
        expectedMethod,
      }: {
        messageType: MessageType;
        expectedMethod: ShowMessageMethod;
      }) => {
        const spy = jest.spyOn(vscode.window, expectedMethod);

        const message = 'Hi, user!';
        await showUserMessage({ type: messageType, message });

        expect(spy).toHaveBeenCalledWith(message);
      },
    );
  });
});
