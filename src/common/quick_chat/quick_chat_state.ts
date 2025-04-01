import { createActor, setup } from 'xstate';
import { log } from '../log';

enum QuickChatState {
  NO_QUICK_CHAT = 'noQuickChat',
  PENDING_USER_INPUT = 'pendingUserInput',
  PROCESSING_REQUEST = 'processingRequest',
  DISPLAYING_RESPONSE = 'displayingResponse',
  QUICK_CHAT_COLLAPSED = 'quickChatCollapsed',
  ERROR = 'errorState',
}

type QuickChatEvent =
  | { type: 'triggerQuickChat' } // opens Quick Chat via shortcut, button, etc.
  | { type: 'sendMessage' } // sends a message
  | { type: 'receiveResponse' } // response is received from API
  | { type: 'closeQuickChat' } // closes Quick Chat input box
  | { type: 'collapseChat' } // collapses chat thread
  | { type: 'expandChat' } // expands chat thread
  | { type: 'errorOccurred' }
  | { type: 'executeSpecialCommand'; command: string }; // sends a special command (/reset, /clear)

export const QuickChatStateMachine = setup({
  types: {
    events: {} as QuickChatEvent,
  },
  actions: {
    notifyEntry: (_, params: { stateName: string }) => {
      log.debug(`[QuickChatStateMachine]: entered ${params.stateName}`);
    },
    executeCommand: (_, params: { command: string }) => {
      log.debug(`[QuickChatStateMachine]: executed special command ${params.command}`);
    },
  },
}).createMachine({
  initial: 'noQuickChat',
  states: {
    [QuickChatState.NO_QUICK_CHAT]: {
      entry: { type: 'notifyEntry', params: () => ({ stateName: 'noQuickChat' }) },
      on: {
        triggerQuickChat: { target: 'pendingUserInput' },
      },
    },
    [QuickChatState.PENDING_USER_INPUT]: {
      entry: { type: 'notifyEntry', params: () => ({ stateName: 'pendingUserInput' }) },
      on: {
        sendMessage: {
          target: 'processingRequest',
        },
        closeQuickChat: {
          target: 'noQuickChat',
        },
      },
    },
    [QuickChatState.PROCESSING_REQUEST]: {
      entry: { type: 'notifyEntry', params: () => ({ stateName: 'processingRequest' }) },
      on: {
        receiveResponse: {
          target: 'displayingResponse',
        },
        errorOccurred: {
          target: 'errorState',
        },
      },
    },
    [QuickChatState.DISPLAYING_RESPONSE]: {
      entry: { type: 'notifyEntry', params: () => ({ stateName: 'displayingResponse' }) },
      on: {
        sendMessage: {
          target: 'processingRequest',
        },
        collapseChat: { target: 'quickChatCollapsed' },
        receiveResponse: { target: 'displayingResponse' },
        triggerQuickChat: { target: 'pendingUserInput' },
        executeSpecialCommand: {
          actions: {
            type: 'executeCommand',
            params: ({ event }) => ({ command: event.command }),
          },
        },
      },
    },
    [QuickChatState.QUICK_CHAT_COLLAPSED]: {
      entry: { type: 'notifyEntry', params: () => ({ stateName: 'quickChatCollapsed' }) },
      on: {
        expandChat: { target: 'displayingResponse' },
        triggerQuickChat: { target: 'pendingUserInput' },
      },
    },
    [QuickChatState.ERROR]: {
      entry: { type: 'notifyEntry', params: () => ({ stateName: 'errorState' }) },
      on: {
        sendMessage: { target: 'processingRequest' },
        triggerQuickChat: { target: 'pendingUserInput' },
      },
    },
  },
});

export const QuickChatActor = createActor(QuickChatStateMachine);
