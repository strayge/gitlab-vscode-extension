import vscode from 'vscode';
import {
  BaseLanguageClient,
  CancellationTokenSource,
  Middleware,
  RegistrationParams,
  RegistrationRequest,
} from 'vscode-languageclient';
import { START_STREAMING_COMMAND } from '@gitlab-org/gitlab-lsp';
import { CodeSuggestionsStateManager } from '../code_suggestions/code_suggestions_state_manager';
import { waitForCancellationToken } from '../utils/wait_for_cancellation_token';
import { waitForMs } from '../utils/wait_for_ms';
import { log } from '../log';
import { CODE_SUGGESTION_STREAM_ACCEPTED_COMMAND } from '../code_suggestions/commands/code_suggestion_stream_accepted';
import { isInlineCompletionList } from '../utils/code_suggestions';
import { CompletionStream, getStreamContextId } from './completion_stream';
import { serializeInlineCompletionContext } from './serialization_utils';

// We need to wait just a bit after cancellation, otherwise the loading icon flickers while someone types
const CANCELLATION_DELAY = 150;

export class LanguageClientMiddleware implements Middleware {
  #stateManager: CodeSuggestionsStateManager;

  #subscriptions: vscode.Disposable[] = [];

  #client?: BaseLanguageClient;

  #activeStreams: Record<string, CompletionStream> = {};

  constructor(stateManager: CodeSuggestionsStateManager) {
    this.#stateManager = stateManager;
  }

  dispose() {
    this.#subscriptions.forEach(s => s.dispose());
  }

  set client(client: BaseLanguageClient) {
    this.#client = client;
  }

  // we disable standard completion from LS and only use inline completion

  provideCompletionItem = () => [];

  async provideInlineCompletionItems(
    document: vscode.TextDocument,
    position: vscode.Position,
    context: vscode.InlineCompletionContext,
    token: vscode.CancellationToken,
    next: (
      document: vscode.TextDocument,
      position: vscode.Position,
      context: vscode.InlineCompletionContext,
      token: vscode.CancellationToken,
    ) => vscode.ProviderResult<vscode.InlineCompletionItem[] | vscode.InlineCompletionList>,
  ) {
    if (!this.#stateManager.isActive()) {
      return [];
    }

    const activeStream = this.#getStreamAt(document, position);
    if (activeStream) {
      return this.#provideStreamingInlineCompletionItems(document, position, token, activeStream);
    }

    try {
      this.#stateManager.setLoading(true);
      this.#cancelAllStreams();

      // Short circuit after both cancellation and time have passed
      const shortCircuit = waitForCancellationToken(token)
        .then(() => waitForMs(CANCELLATION_DELAY))
        .then(() => []);

      const response = await Promise.race([
        shortCircuit,
        next(document, position, serializeInlineCompletionContext(context), token),
      ]);

      if (isInlineCompletionList(response)) {
        const command = response.items?.[0]?.command?.command;
        if (command === START_STREAMING_COMMAND) {
          const [streamId, uniqueTrackingId] = response.items?.[0]?.command?.arguments ?? [];

          await this.#listenToIncomingStream(document, position, streamId, uniqueTrackingId);
          return [];
        }
      }

      return response;
    } catch (e) {
      log.error(e);
      return [];
    } finally {
      this.#stateManager.setLoading(false);
    }
  }

  async #listenToIncomingStream(
    document: vscode.TextDocument,
    position: vscode.Position,
    streamId: string,
    uniqueTrackingId: string,
  ) {
    if (!this.#client) {
      log.error(
        'Invoking LanguageServer client without initializing the inline completion middleware',
      );
      return;
    }

    const stream = new CompletionStream({
      client: this.#client,
      streamId,
      uniqueTrackingId,
      onCancelDetached: _stream => this.#stateManager.setLoadingResource(_stream, false),
    });

    try {
      this.#stateManager.setLoadingResource(stream, true);
    } catch (e) {
      this.#stateManager.setLoadingResource(stream, false);
      throw e;
    }

    this.#saveStreamAt(document, position, stream);

    LanguageClientMiddleware.forceTriggerInlineCompletion().catch(e => log.error(e));
  }

  async #provideStreamingInlineCompletionItems(
    document: vscode.TextDocument,
    position: vscode.Position,
    token: vscode.CancellationToken,
    stream: CompletionStream,
  ): Promise<vscode.InlineCompletionItem[] | vscode.InlineCompletionList | undefined> {
    if (!this.#client) {
      log.error(
        'Invoking LanguageServer client without initializing the inline completion middleware',
      );
      return [];
    }

    if (token.isCancellationRequested) {
      stream.cancel();
    }

    token.onCancellationRequested(() => stream.cancel());

    const streamResult = await stream.iterator.next();
    log.debug(`streamResult.done = ${streamResult.done}`);

    const acceptedCommand: vscode.Command = {
      title: 'Code Suggestion Stream Accepted',
      command: CODE_SUGGESTION_STREAM_ACCEPTED_COMMAND,
      arguments: [stream],
    };
    const { completion } = streamResult.value;

    if (streamResult.done) {
      if (streamResult.value.canceled) {
        await waitForMs(CANCELLATION_DELAY);
      }

      this.#stateManager.setLoadingResource(stream, false);
      this.#deleteStreamAt(document, position);
    } else {
      setTimeout(() => {
        LanguageClientMiddleware.forceTriggerInlineCompletion().catch(e => log.error(e));
      }, 0);
    }

    return [
      new vscode.InlineCompletionItem(
        completion,
        new vscode.Range(position, position),
        acceptedCommand,
      ),
    ];
  }

  static async forceTriggerInlineCompletion(): Promise<void> {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      return;
    }

    const { document } = editor;
    const activePosition = editor.selection.active;
    const activeOffset = document.offsetAt(activePosition);

    if (activeOffset === 0) {
      return;
    }

    const prevCharPosition = document.positionAt(activeOffset - 1);
    const replaceRange = new vscode.Range(prevCharPosition, activePosition);
    const value = document.getText(replaceRange);

    await editor.edit(edit => edit.replace(replaceRange, value));
  }

  /**
   * Log the registration params for observability
   */
  handleRegisterCapability = async (
    params: RegistrationParams,
    next: RegistrationRequest.HandlerSignature,
  ): Promise<void> => {
    const cancellation = new CancellationTokenSource();
    for (const registration of params.registrations) {
      log.info(`handleRegisterCapability: ${JSON.stringify(registration, null, 2)}`);
    }

    await next(params, cancellation.token);
  };

  #getStreamAt(
    document: vscode.TextDocument,
    position: vscode.Position,
  ): CompletionStream | undefined {
    return this.#activeStreams[getStreamContextId(document, position)];
  }

  #saveStreamAt(
    document: vscode.TextDocument,
    position: vscode.Position,
    stream: CompletionStream,
  ): void {
    this.#activeStreams[getStreamContextId(document, position)] = stream;
  }

  #deleteStreamAt(document: vscode.TextDocument, position: vscode.Position): void {
    // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
    delete this.#activeStreams[getStreamContextId(document, position)];
  }

  #cancelAllStreams(): void {
    Object.entries(this.#activeStreams).forEach(([contextId, oldStream]) => {
      oldStream.cancel();
      this.#stateManager.setLoadingResource(oldStream, false);
      // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
      delete this.#activeStreams[contextId];
    });
  }

  didOpen(
    document: vscode.TextDocument,
    next: (document: vscode.TextDocument) => Promise<void>,
  ): Promise<void> {
    if (document.uri.scheme !== 'file') {
      return next(document);
    }

    const openTabUris = new Set(
      vscode.window.tabGroups.all.flatMap(tabGroup =>
        tabGroup.tabs
          .filter(tab => tab.input instanceof vscode.TabInputText)
          .map(tab => {
            const input = tab.input as vscode.TabInputText;
            return input.uri.toString();
          }),
      ),
    );

    const isDocumentActuallyOpen = openTabUris.has(document.uri.toString());
    if (isDocumentActuallyOpen) {
      return next(document);
    }

    log.debug(
      `[LanguageClientMiddleware] TextDocument "didOpen" event intercepted, but document is not actually open. Preventing event emitting. ${document.uri.toString()}`,
    );
    return Promise.resolve();
  }
}
