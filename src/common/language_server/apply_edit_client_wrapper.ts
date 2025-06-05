import {
  ApplyWorkspaceEditParams,
  ApplyWorkspaceEditResult,
  BaseLanguageClient,
} from 'vscode-languageclient';

export interface ApplyEditMiddleware {
  process(
    params: ApplyWorkspaceEditParams,
    next: (params: ApplyWorkspaceEditParams) => Promise<ApplyWorkspaceEditResult>,
  ): Promise<ApplyWorkspaceEditResult>;
}

export class ApplyEditClientWrapper {
  #middlewares: ApplyEditMiddleware[] = [];

  #originalHandler: (params: ApplyWorkspaceEditParams) => Promise<ApplyWorkspaceEditResult>;

  constructor(private client: BaseLanguageClient) {
    // setup intercepting the original applyEdit handler, the handler is private so we need to extract it this way
    // we also throw an error that fails LS client startup if the private handler is missing
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    this.#originalHandler = (this.client as any).handleApplyWorkspaceEdit?.bind(this.client);
    if (!this.#originalHandler) {
      throw new Error(
        'Unrecoverable error: Original applyEdit handler not found on the LS client. This can only happen when updating the Language Client library. Please report this to the maintainers.',
      );
    }

    this.client.onRequest('workspace/applyEdit', async (params: ApplyWorkspaceEditParams) => {
      return this.#processWithMiddlewares(params, 0);
    });
  }

  addApplyEditMiddleware(middleware: ApplyEditMiddleware): void {
    this.#middlewares.push(middleware);
  }

  async #processWithMiddlewares(
    params: ApplyWorkspaceEditParams,
    index: number,
  ): Promise<ApplyWorkspaceEditResult> {
    if (index >= this.#middlewares.length) {
      return this.#originalHandler(params);
    }

    const middleware = this.#middlewares[index];
    const next = (nextParams: ApplyWorkspaceEditParams) =>
      this.#processWithMiddlewares(nextParams, index + 1);

    return middleware.process(params, next);
  }
}
