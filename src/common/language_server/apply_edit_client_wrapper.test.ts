import { ApplyWorkspaceEditParams, BaseLanguageClient } from 'vscode-languageclient';
import { createFakePartial } from '../test_utils/create_fake_partial';
import { ApplyEditClientWrapper, ApplyEditMiddleware } from './apply_edit_client_wrapper';

describe('ApplyEditClientWrapper', () => {
  it('should process workspace edit through middleware chain', async () => {
    const mockOriginalHandler = jest.fn().mockResolvedValue({ applied: true });
    const mockClient = createFakePartial<BaseLanguageClient>({
      handleApplyWorkspaceEdit: mockOriginalHandler,
      onRequest: jest.fn(),
    } as Partial<BaseLanguageClient>);

    const mockMiddleware = createFakePartial<ApplyEditMiddleware>({
      process: jest.fn().mockImplementation(async (params, next) => {
        const result = await next(params);
        return { ...result, modified: true };
      }),
    });

    const wrapper = new ApplyEditClientWrapper(mockClient);
    wrapper.addApplyEditMiddleware(mockMiddleware);

    expect(mockClient.onRequest).toHaveBeenCalledWith('workspace/applyEdit', expect.any(Function));

    // Get the handler that was registered with onRequest
    const registeredHandler = jest.mocked(mockClient.onRequest).mock.calls[0][1];

    const params = createFakePartial<ApplyWorkspaceEditParams>({
      edit: {
        documentChanges: [],
      },
    });
    const result = await registeredHandler(params);

    expect(mockMiddleware.process).toHaveBeenCalledWith(params, expect.any(Function));
    expect(mockOriginalHandler).toHaveBeenCalledWith(params);
    expect(result).toEqual({ applied: true, modified: true });
  });
});
