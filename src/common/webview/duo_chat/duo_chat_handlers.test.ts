import * as vscode from 'vscode';
import { DUO_CHAT_WEBVIEW_ID } from '../../constants';
import { WebviewMessageRegistry } from '../message_handlers/webview_message_registry';
import { createFakePartial } from '../../test_utils/create_fake_partial';
import { getWebviewMessageRegistrySingleton } from '../setup_webviews';
import {
  registerDuoChatHandlers,
  showUserMessage,
  MessageType,
  insertCodeSnippet,
} from './duo_chat_handlers';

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
      registerRequestHandler: jest.fn(),
      registerNotificationHandler: jest.fn(),
    });

    jest.mocked(getWebviewMessageRegistrySingleton).mockReturnValue(mockRegistry);
    registerDuoChatHandlers(mockRegistry);
  });

  it('should register a handler for `getCurrentFileContext` request', () => {
    expect(mockRegistry.registerRequestHandler).toHaveBeenCalledWith(
      DUO_CHAT_WEBVIEW_ID,
      'getCurrentFileContext',
      expect.any(Function),
    );
  });

  it('should register a handler for `insertCodeSnippet` notification', () => {
    expect(mockRegistry.registerNotificationHandler).toHaveBeenCalledWith(
      DUO_CHAT_WEBVIEW_ID,
      'insertCodeSnippet',
      expect.any(Function),
    );
  });

  it('should register a handler for `showMessage` notification', () => {
    expect(mockRegistry.registerNotificationHandler).toHaveBeenCalledWith(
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

describe('insertCodeSnippet', () => {
  const mockEditor = createFakePartial<vscode.TextEditor>({
    insertSnippet: jest.fn(),
  });

  it('should show a warning message when there is no active editor', async () => {
    vscode.window.activeTextEditor = undefined;

    const snippet = 'console.log($1);';
    await insertCodeSnippet({ snippet });

    expect(vscode.window.showWarningMessage).toHaveBeenCalledWith(
      "There's no active editor to insert the snippet into.",
    );
    expect(mockEditor.insertSnippet).not.toHaveBeenCalled();
  });

  it('should insert the snippet into the active editor', async () => {
    vscode.window.activeTextEditor = mockEditor;

    const snippet = 'console.log($1);';
    await insertCodeSnippet({ snippet });

    expect(vscode.window.showWarningMessage).not.toHaveBeenCalled();
    expect(mockEditor.insertSnippet).toHaveBeenCalledWith(new vscode.SnippetString(snippet));
  });

  it('should not insert the snippet if no snippet is provided', async () => {
    vscode.window.activeTextEditor = mockEditor;

    await insertCodeSnippet({});

    expect(vscode.window.showWarningMessage).not.toHaveBeenCalled();
    expect(mockEditor.insertSnippet).not.toHaveBeenCalled();
  });
});
