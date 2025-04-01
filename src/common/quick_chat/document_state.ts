import { assign, setup } from 'xstate';
import vscode from 'vscode';
import { log } from '../log';
import { COMMENT_CONTROLLER_ID } from './utils';

enum DocumentState {
  NO_QUICK_CHAT = 'noQuickChat', // initial state before initialization
  IN_CURRENT_DOC = 'inCurrentDocument', // Quick Chat is in the current active document
  IN_DIFF_DOC = 'inDifferentDocument', // Quick Chat is in a document different from the active one
}

type DocumentEvent =
  | { type: 'initialized'; threadPath: vscode.Uri } // initial document state setup
  | { type: 'switchDocument'; documentPath: vscode.Uri | undefined } //  switches to a different document
  | { type: 'returnToDocument' }; // returns to the document with the Quick Chat

export const DocumentStateMachine = setup({
  actions: {
    notifyEntry: (_, params: { stateName: string }) => {
      log.debug(`[DocumentStateMachine]: entered ${params.stateName}`);
    },
  },
  types: {
    events: {} as DocumentEvent,
    context: {} as { threadPath: vscode.Uri | undefined; documentPath: vscode.Uri | undefined },
  },
  guards: {
    threadInActiveDoc: ({ context }, params: { documentPath: vscode.Uri | undefined }) => {
      return (
        context.threadPath === params.documentPath ||
        // If we are in comment input, thread is in active doc
        params.documentPath?.authority === COMMENT_CONTROLLER_ID
      );
    },
  },
}).createMachine({
  context: { threadPath: undefined, documentPath: undefined },
  initial: 'noQuickChat',
  states: {
    [DocumentState.NO_QUICK_CHAT]: {
      on: {
        initialized: {
          target: 'inCurrentDocument',
          actions: assign({
            threadPath: ({ event }) => event.threadPath,
          }),
        },
      },
    },
    [DocumentState.IN_CURRENT_DOC]: {
      entry: { type: 'notifyEntry', params: () => ({ stateName: 'inCurrentDocument' }) },
      on: {
        switchDocument: [
          {
            guard: {
              type: 'threadInActiveDoc',
              params: ({ event }) => ({
                documentPath: event.documentPath,
              }),
            },
            target: 'inCurrentDocument',
          },
          {
            target: 'inDifferentDocument',
            actions: assign({
              documentPath: ({ event }) => event.documentPath,
            }),
          },
        ],
      },
    },
    [DocumentState.IN_DIFF_DOC]: {
      entry: { type: 'notifyEntry', params: () => ({ stateName: 'inDifferentDocument' }) },
      on: {
        switchDocument: [
          // if threadInActiveDoc is true, transition to inCurrentDocument
          {
            guard: {
              type: 'threadInActiveDoc',
              params: ({ event }) => ({
                documentPath: event.documentPath,
              }),
            },
            target: 'inCurrentDocument',
            actions: assign({
              documentPath: ({ event }) => event.documentPath,
            }),
          },
          // default transition to inDifferentDocument
          {
            target: 'inDifferentDocument',
            actions: assign({
              documentPath: ({ event }) => event.documentPath,
            }),
          },
        ],
      },
    },
  },
});
