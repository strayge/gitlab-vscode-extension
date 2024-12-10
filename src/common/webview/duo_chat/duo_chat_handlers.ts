import { DUO_CHAT_WEBVIEW_ID } from '../../constants';
import { getActiveFileContext } from '../../chat/gitlab_chat_file_context';
import { WebviewMessageRegistry } from '../message_handlers/webview_message_registry';

export const registerDuoChatHandlers = (registry: WebviewMessageRegistry) => {
  registry.registerRequestHandler(
    DUO_CHAT_WEBVIEW_ID,
    'getCurrentFileContext',
    getActiveFileContext,
  );
};
