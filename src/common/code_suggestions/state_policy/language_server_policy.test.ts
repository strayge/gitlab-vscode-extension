import vscode from 'vscode';
import { BaseLanguageClient } from 'vscode-languageclient';
import {
  CHAT,
  CODE_SUGGESTIONS,
  DUO_DISABLED_FOR_PROJECT,
  FeatureStateNotificationParams,
  StateCheckId,
} from '@gitlab-org/gitlab-lsp';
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
  let sendNotification: (params: FeatureStateNotificationParams) => void;
  const engageListener = jest.fn();

  const engagedPolicyParams = createFakePartial<FeatureStateNotificationParams>([
    {
      featureId: CODE_SUGGESTIONS,
      engagedChecks: [
        {
          checkId: UNSUPPORTED_LANGUAGE,
          details: 'test',
        },
      ],
    },
  ]);

  const anotherEngagedPolicyParams = createFakePartial<FeatureStateNotificationParams>([
    {
      featureId: CODE_SUGGESTIONS,
      engagedChecks: [
        {
          checkId: 'test' as StateCheckId,
          details: 'test',
        },
      ],
    },
  ]);

  const notEngagedParams = createFakePartial<FeatureStateNotificationParams>([]);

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
    sendNotification(engagedPolicyParams);

    expect(policy.engaged).toBe(true);
    expect(policy.state).toBe(UNSUPPORTED_LANGUAGE);
  });

  it('is NOT engaged when LS notifies about the code suggestions state with an empty state', () => {
    const params = createFakePartial<FeatureStateNotificationParams>([]);
    sendNotification(params);

    expect(policy.engaged).toBe(false);
    expect(policy.state).toBe(undefined);
  });

  it('fires onEngagedChange after updating the policy', () => {
    engageListener.mockImplementation(() => {
      expect(policy.engaged).toBe(true);
      expect(policy.state).toBe(UNSUPPORTED_LANGUAGE);
    });

    expect(engageListener).not.toHaveBeenCalled();

    sendNotification(engagedPolicyParams);

    expect(engageListener).toHaveBeenCalledTimes(1);
  });

  it('fires onEngagedChange only when state changes', () => {
    sendNotification(notEngagedParams);
    sendNotification(notEngagedParams);
    sendNotification(engagedPolicyParams); // triggers change -> true
    sendNotification(engagedPolicyParams);
    sendNotification(anotherEngagedPolicyParams); // triggers change -> true
    sendNotification(notEngagedParams); // triggers change -> false

    expect(engageListener.mock.calls).toEqual([[true], [true], [false]]);
  });

  it('disposes the client notification disposable', () => {
    expect(mockOnNotificationDisposable).not.toHaveBeenCalled();

    policy.dispose();

    expect(mockOnNotificationDisposable).toHaveBeenCalledTimes(1);
  });

  describe('Chat state', () => {
    it('should run command to disable chat when LS policy is engaged', () => {
      const chatDisabledParams = createFakePartial<FeatureStateNotificationParams>([
        {
          featureId: CHAT,
          engagedChecks: [
            {
              checkId: DUO_DISABLED_FOR_PROJECT,
            },
          ],
        },
      ]);

      sendNotification(chatDisabledParams);

      expect(vscode.commands.executeCommand).toHaveBeenCalledWith(
        'setContext',
        'gitlab:chatAvailableForProject',
        false,
      );
    });

    it('should run command to enable chat when no chat-related policy is engaged', () => {
      const chatDisabledParams = createFakePartial<FeatureStateNotificationParams>([
        {
          featureId: CODE_SUGGESTIONS,
          engagedChecks: [
            {
              checkId: UNSUPPORTED_LANGUAGE,
            },
          ],
        },
        {
          featureId: CHAT,
          engagedChecks: [],
        },
      ]);

      sendNotification(chatDisabledParams);

      expect(vscode.commands.executeCommand).toHaveBeenCalledWith(
        'setContext',
        'gitlab:chatAvailableForProject',
        true,
      );
    });
  });
});
