import { DUO_CHAT_WEBVIEW_ID } from '../../constants';
import { WebviewMessageRegistry } from '../message_handlers/webview_message_registry';
import { createFakePartial } from '../../test_utils/create_fake_partial';
import { getWebviewMessageRegistrySingleton } from '../setup_webviews';
import { registerDuoChatHandlers } from './duo_chat_handlers';

jest.mock('../setup_webviews');

describe('registerDuoChatHandlers', () => {
  let mockRegistry: WebviewMessageRegistry;

  beforeEach(() => {
    mockRegistry = createFakePartial<WebviewMessageRegistry>({
      registerRequestHandler: jest.fn(),
    });

    jest.mocked(getWebviewMessageRegistrySingleton).mockReturnValue(mockRegistry);
  });

  it('should register a handler for `getCurrentFileContext` request', () => {
    registerDuoChatHandlers(mockRegistry);
    expect(mockRegistry.registerRequestHandler).toHaveBeenCalledWith(
      DUO_CHAT_WEBVIEW_ID,
      'getCurrentFileContext',
      expect.any(Function),
    );
  });
});
