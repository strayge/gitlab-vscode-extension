import { log } from '../../log';
import { WebviewMessageRegistry } from './webview_message_registry';

jest.mock('../../log');

describe('WebviewMessageRegistry', () => {
  let registry: WebviewMessageRegistry;

  beforeEach(() => {
    registry = new WebviewMessageRegistry();
    jest.clearAllMocks();
  });

  describe('registerRequestHandler', () => {
    it('registers a request handler for a specific webview and message type', () => {
      const handler = jest.fn();
      registry.registerRequestHandler('webview1', 'message1', handler);

      const retrievedHandler = registry.getRequestHandler('webview1', 'message1');
      expect(retrievedHandler).toBe(handler);
    });
  });

  describe('registerNotificationHandler', () => {
    it('registers a notification handler for a specific webview and message type', () => {
      const handler = jest.fn();
      registry.registerNotificationHandler('webview1', 'message1', handler);

      const retrievedHandler = registry.getNotificationHandler('webview1', 'message1');
      expect(retrievedHandler).toBe(handler);
    });
  });

  describe('getRequestHandler', () => {
    it('returns undefined if no handler is registered', () => {
      const handler = registry.getRequestHandler('webview1', 'message1');
      expect(handler).toBeUndefined();
    });
  });

  describe('getNotificationHandler', () => {
    it('returns undefined if no handler is registered', () => {
      const handler = registry.getNotificationHandler('webview1', 'message1');
      expect(handler).toBeUndefined();
    });
  });

  describe('handleRequest', () => {
    it('calls the registered request handler and returns its result', async () => {
      const handler = jest.fn().mockResolvedValue('response');
      registry.registerRequestHandler('webview1', 'message1', handler);

      const result = await registry.handleRequest('webview1', {
        type: 'message1',
        payload: 'test',
      });

      expect(handler).toHaveBeenCalledWith('test');
      expect(result).toBe('response');
    });

    it('logs an error and returns undefined if no handler is found', async () => {
      const result = await registry.handleRequest('webview1', {
        type: 'message1',
        payload: 'test',
      });

      expect(log.error).toHaveBeenCalledWith(
        "No request handler found for webview 'webview1' and message 'message1'",
      );
      expect(result).toBeUndefined();
    });

    it('logs an error and returns undefined if the handler throws an error', async () => {
      const handler = jest.fn().mockRejectedValue(new Error('Handler error'));
      registry.registerRequestHandler('webview1', 'message1', handler);

      const result = await registry.handleRequest('webview1', {
        type: 'message1',
        payload: 'test',
      });

      expect(log.error).toHaveBeenCalledWith(
        "Error handling request 'message1' for webview 'webview1':",
        expect.any(Error),
      );
      expect(result).toBeUndefined();
    });
  });

  describe('handleNotification', () => {
    it('calls the registered notification handler', async () => {
      const handler = jest.fn();
      registry.registerNotificationHandler('webview1', 'message1', handler);

      await registry.handleNotification('webview1', { type: 'message1', payload: 'test' });

      expect(handler).toHaveBeenCalledWith('test');
    });

    it('logs a warning if no handler is found', async () => {
      await registry.handleNotification('webview1', { type: 'message1', payload: 'test' });

      expect(log.warn).toHaveBeenCalledWith(
        "No notification handler found for webview 'webview1' and message 'message1'",
      );
    });

    it('logs an error if the handler throws an error', async () => {
      const handler = jest.fn(() => {
        throw new Error('Handler error');
      });
      registry.registerNotificationHandler('webview1', 'message1', handler);

      await registry.handleNotification('webview1', { type: 'message1', payload: 'test' });

      expect(log.error).toHaveBeenCalledWith(
        "Error handling notification 'message1' for webview 'webview1':",
        expect.any(Error),
      );
    });
  });
});
