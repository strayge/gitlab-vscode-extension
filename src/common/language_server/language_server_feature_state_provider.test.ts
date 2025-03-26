import {
  CHAT,
  CODE_SUGGESTIONS,
  FeatureState,
  FeatureStateCheck,
  CHAT_NO_LICENSE,
} from '@gitlab-org/gitlab-lsp';
import { createFakePartial } from '../test_utils/create_fake_partial';
import { LanguageServerFeatureStateProvider } from './language_server_feature_state_provider';

describe('LanguageServerFeatureStateProvider', () => {
  let languageServerFeatureStateProvider: LanguageServerFeatureStateProvider;

  beforeEach(() => {
    languageServerFeatureStateProvider = new LanguageServerFeatureStateProvider();
  });

  it('should initialize with an empty state', () => {
    expect(languageServerFeatureStateProvider.state).toEqual([]);
  });

  it('should update state and emit an event when "setStates" is called', () => {
    const mockStates: FeatureState[] = [{ featureId: CHAT, engagedChecks: [] }];

    languageServerFeatureStateProvider.setStates(mockStates);

    expect(languageServerFeatureStateProvider.state).toEqual(mockStates);
  });

  it('should call "onChange" listener with the initial state when listener is added', () => {
    const listener = jest.fn();
    const mockStates: FeatureState[] = [
      {
        featureId: CHAT,
        engagedChecks: [
          createFakePartial<FeatureStateCheck<typeof CHAT_NO_LICENSE>>({
            details: 'No chat license.',
          }),
        ],
      },
    ];
    languageServerFeatureStateProvider.setStates(mockStates);
    expect(listener).not.toHaveBeenCalled();

    languageServerFeatureStateProvider.onChange(listener);

    expect(listener).toHaveBeenCalledWith(mockStates);
  });

  it('should call "onChange" listener with the new state when state is updated', () => {
    const listener = jest.fn();

    languageServerFeatureStateProvider.onChange(listener);
    const mockStates: FeatureState[] = [
      { featureId: CHAT, engagedChecks: [] },
      { featureId: CODE_SUGGESTIONS, engagedChecks: [] },
    ];
    languageServerFeatureStateProvider.setStates(mockStates);
    expect(listener).toHaveBeenCalledWith(mockStates);
  });
});
