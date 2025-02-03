import * as vscode from 'vscode';
import { DUO_CHAT_WEBVIEW_ID } from '../../constants';
import { WebviewMessageRegistry } from '../message_handlers/webview_message_registry';
import { createFakePartial } from '../../test_utils/create_fake_partial';
import { registerDuoChatHandlers, showUserMessage, MessageType } from './duo_chat_handlers';

jest.mock('../setup_webviews');

jest.mock('vscode', () => ({
  window: {
    activeTextEditor: null,
    showInformationMessage: jest.fn(),
    showWarningMessage: jest.fn(),
    showErrorMessage: jest.fn(),
  },
  SnippetString: jest.fn(),
  ViewColumn: {
    One: 1,
    Beside: -2,
  },
}));

describe('registerDuoChatHandlers', () => {
  let mockRegistry: WebviewMessageRegistry;

  beforeEach(() => {
    mockRegistry = createFakePartial<WebviewMessageRegistry>({
      onRequest: jest.fn(),
      onNotification: jest.fn(),
    });

    registerDuoChatHandlers(mockRegistry);
  });

  it('should register a handler for `getCurrentFileContext` request', () => {
    expect(mockRegistry.onRequest).toHaveBeenCalledWith(
      DUO_CHAT_WEBVIEW_ID,
      'getCurrentFileContext',
      expect.any(Function),
    );
  });

  it('should register a handler for `insertCodeSnippet` notification', () => {
    expect(mockRegistry.onNotification).toHaveBeenCalledWith(
      DUO_CHAT_WEBVIEW_ID,
      'insertCodeSnippet',
      expect.any(Function),
    );
  });

  it('should register a handler for `copyCodeSnippet` notification', () => {
    expect(mockRegistry.onNotification).toHaveBeenCalledWith(
      DUO_CHAT_WEBVIEW_ID,
      'copyCodeSnippet',
      expect.any(Function),
    );
  });

  it('should register a handler for `showMessage` notification', () => {
    expect(mockRegistry.onNotification).toHaveBeenCalledWith(
      DUO_CHAT_WEBVIEW_ID,
      'showMessage',
      expect.any(Function),
    );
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
