import { log } from '../../log';

type NotificationHandler = (payload: unknown) => Promise<void> | void;
type RequestHandler = (payload: unknown) => Promise<unknown> | unknown;

export class WebviewMessageRegistry {
  #requestHandlers: Map<string, Map<string, RequestHandler>> = new Map();

  #notificationHandlers: Map<string, Map<string, NotificationHandler>> = new Map();

  registerRequestHandler(webviewId: string, messageId: string, handler: RequestHandler) {
    if (!this.#requestHandlers.has(webviewId)) {
      this.#requestHandlers.set(webviewId, new Map());
    }
    const webviewHandlers = this.#requestHandlers.get(webviewId);
    if (webviewHandlers) {
      webviewHandlers.set(messageId, handler);
    }
  }

  registerNotificationHandler(webviewId: string, messageId: string, handler: NotificationHandler) {
    if (!this.#notificationHandlers.has(webviewId)) {
      this.#notificationHandlers.set(webviewId, new Map());
    }
    const webviewHandlers = this.#notificationHandlers.get(webviewId);
    if (webviewHandlers) {
      webviewHandlers.set(messageId, handler);
    }
  }

  getRequestHandler(webviewId: string, messageId: string): RequestHandler | undefined {
    return this.#requestHandlers.get(webviewId)?.get(messageId);
  }

  getNotificationHandler(webviewId: string, messageId: string): NotificationHandler | undefined {
    return this.#notificationHandlers.get(webviewId)?.get(messageId);
  }

  async handleRequest(
    webviewId: string,
    message: { type: string; payload: unknown },
  ): Promise<unknown> {
    const { type, payload } = message;
    const handler = this.getRequestHandler(webviewId, type);

    if (!handler) {
      log.error(`No request handler found for webview '${webviewId}' and message '${type}'`);
      return undefined;
    }

    try {
      const result = await handler(payload);
      return result;
    } catch (error) {
      log.error(`Error handling request '${type}' for webview '${webviewId}':`, error);
      return undefined;
    }
  }

  async handleNotification(
    webviewId: string,
    message: { type: string; payload: unknown },
  ): Promise<void> {
    const { type, payload } = message;
    const handler = this.getNotificationHandler(webviewId, type);

    if (!handler) {
      log.warn(`No notification handler found for webview '${webviewId}' and message '${type}'`);
      return;
    }

    try {
      await handler(payload);
    } catch (error) {
      log.error(`Error handling notification '${type}' for webview '${webviewId}':`, error);
    }
  }
}
