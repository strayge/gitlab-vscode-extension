import { CHAT, CODE_SUGGESTIONS, FeatureState } from '@gitlab-org/gitlab-lsp';
import { FeatureStateManager } from './feature_state_manager';

describe('FeatureStateManager', () => {
  let featureStateManager: FeatureStateManager;

  beforeEach(() => {
    featureStateManager = new FeatureStateManager();
  });

  it('should initialize with an empty state', () => {
    expect(featureStateManager.state).toEqual([]);
  });

  it('should update state and emit an event when "setStates" is called', () => {
    const mockStates: FeatureState[] = [{ featureId: CHAT, engagedChecks: [] }];

    featureStateManager.setStates(mockStates);

    expect(featureStateManager.state).toEqual(mockStates);
  });

  it('should call "onChange" listener with the new state when state is updated', () => {
    const listener = jest.fn();

    featureStateManager.onChange(listener);
    const mockStates: FeatureState[] = [
      { featureId: CHAT, engagedChecks: [] },
      { featureId: CODE_SUGGESTIONS, engagedChecks: [] },
    ];
    featureStateManager.setStates(mockStates);
    expect(listener).toHaveBeenCalledWith(mockStates);
  });
});
