import { BaseLanguageClient } from 'vscode-languageclient';
import { CodeSuggestionsLSState } from '@gitlab-org/gitlab-lsp';
import { createFakePartial } from '../../test_utils/create_fake_partial';
import { LanguageServerPolicy, UNSUPPORTED_LANGUAGE } from './language_server_policy';

describe('LanguageServerPolicy', () => {
  let policy: LanguageServerPolicy;
  const mockOnNotification = jest.fn();
  const mockOnNotificationDisposable = jest.fn();
  const client = createFakePartial<BaseLanguageClient>({
    onNotification: mockOnNotification,
    sendNotification: jest.fn(),
  });
  let sendNotification: (params: CodeSuggestionsLSState) => void;
  const engageListener = jest.fn();

  beforeEach(async () => {
    jest.resetAllMocks();
    policy = new LanguageServerPolicy(client);
    mockOnNotification.mockImplementation((_, _callback) => {
      sendNotification = _callback;
      return { dispose: mockOnNotificationDisposable };
    });
    await policy.init();

    policy.onEngagedChange(engageListener);
  });

  it('is engaged when LS notifies about the code suggestions state change with NON-empty state', () => {
    sendNotification(UNSUPPORTED_LANGUAGE);

    expect(policy.engaged).toBe(true);
    expect(policy.state).toBe(UNSUPPORTED_LANGUAGE);
  });

  it('is NOT engaged when LS notifies about the code suggestions state with an empty state', () => {
    sendNotification(undefined);

    expect(policy.engaged).toBe(false);
    expect(policy.state).toBe(undefined);
  });

  it('fires onEngagedChange after updating the policy', () => {
    engageListener.mockImplementation(() => {
      expect(policy.engaged).toBe(true);
      expect(policy.state).toBe(UNSUPPORTED_LANGUAGE);
    });

    expect(engageListener).not.toHaveBeenCalled();

    sendNotification(UNSUPPORTED_LANGUAGE);

    expect(engageListener).toHaveBeenCalledTimes(1);
  });

  it('fires onEngagedChange only when state changes', () => {
    sendNotification(undefined);
    sendNotification(undefined);
    sendNotification(UNSUPPORTED_LANGUAGE); // triggers change -> true
    sendNotification(UNSUPPORTED_LANGUAGE);
    sendNotification('some-new-state' as CodeSuggestionsLSState); // triggers change -> true
    sendNotification(undefined); // triggers change -> false

    expect(engageListener.mock.calls).toEqual([[true], [true], [false]]);
  });

  it('disposes the client notification disposable', () => {
    expect(mockOnNotificationDisposable).not.toHaveBeenCalled();

    policy.dispose();

    expect(mockOnNotificationDisposable).toHaveBeenCalledTimes(1);
  });
});
