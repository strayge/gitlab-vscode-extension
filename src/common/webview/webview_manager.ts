import { WebviewThemePublisher } from './theme/types';
import { WebviewNotificationHandlersRegistrar } from './message_handlers/types';
import { WebviewInfoProvider } from './webview_info_provider';

export interface WebviewManager
  extends WebviewInfoProvider,
    WebviewThemePublisher,
    WebviewNotificationHandlersRegistrar {}
