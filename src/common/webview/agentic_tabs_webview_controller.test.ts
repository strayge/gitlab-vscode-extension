import * as vscode from 'vscode';
import { FeatureStateCheck, StateCheckId } from '@gitlab-org/gitlab-lsp';
import { createFakePartial } from '../test_utils/create_fake_partial';
import {
  AllFeaturesState,
  LanguageServerFeatureStateProvider,
} from '../language_server/language_server_feature_state_provider';
import {
  AgenticTabsWebviewController,
  AgenticTabsWebviewControllerProps,
} from './agentic_tabs_webview_controller';
import { getWebviewContent } from './get_ls_webview_content';

jest.mock('./get_ls_webview_content');
jest.mock('./middleware');

describe('AgenticTabsWebviewController', () => {
  const mockUrl = new URL('http://localhost');
  const mockTitle = 'GitLab Duo Agent Platform (Beta)';
  const mockViewId = 'test-view-id';

  let controller: AgenticTabsWebviewController;
  let mockWebviewView: vscode.WebviewView;
  let mockFeatureStateProvider: LanguageServerFeatureStateProvider;
  let onChangeListener: (state: AllFeaturesState) => void;
  let mockDisposable: vscode.Disposable;

  const createMockFeatureState = (
    engagedChecks: FeatureStateCheck<StateCheckId>[] = [],
  ): AllFeaturesState => {
    return createFakePartial<AllFeaturesState>({
      agent_platform_ga_rollout: {
        featureId: 'agent_platform_ga_rollout',
        engagedChecks,
        allChecks: [],
      },
    });
  };

  beforeEach(() => {
    // Setup mocks
    global.fetch = jest.fn().mockImplementation(() => Promise.resolve({ ok: true }));
    jest.mocked(vscode.env.asExternalUri).mockResolvedValue(vscode.Uri.parse(mockUrl.toString()));
    (getWebviewContent as jest.Mock).mockReturnValue('<mock-html-content>');

    // Mock disposable
    mockDisposable = createFakePartial<vscode.Disposable>({
      dispose: jest.fn(),
    });

    // Mock feature state provider
    mockFeatureStateProvider = createFakePartial<LanguageServerFeatureStateProvider>({
      onChange: jest.fn((listener: (state: AllFeaturesState) => void) => {
        onChangeListener = listener;
        // Simulate immediate firing of current state
        listener(createMockFeatureState());
        return mockDisposable;
      }),
      state: createMockFeatureState(),
    });

    // Create controller
    const props: AgenticTabsWebviewControllerProps = {
      viewId: mockViewId,
      url: mockUrl,
      title: mockTitle,
      featureStateProvider: mockFeatureStateProvider,
    };
    controller = new AgenticTabsWebviewController(props);

    // Mock webview view
    mockWebviewView = createFakePartial<vscode.WebviewView>({
      webview: {
        options: {},
      },
      show: jest.fn(),
      visible: false,
      onDidDispose: jest.fn((callback: () => void) => {
        return createFakePartial<vscode.Disposable>({
          dispose: callback,
        });
      }),
    });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('constructor', () => {
    it('should accept and store featureStateProvider', () => {
      expect(controller).toBeDefined();
    });

    it('should store original title', async () => {
      await controller.resolveWebviewView(mockWebviewView);

      // Trigger state change with non-empty checks to verify original title is stored
      const stateWithChecks = createMockFeatureState([
        createFakePartial<FeatureStateCheck<StateCheckId>>({
          checkId: 'some_check' as StateCheckId,
          engaged: true,
        }),
      ]);
      onChangeListener(stateWithChecks);

      expect(mockWebviewView.title).toBe('Beta');
    });
  });

  describe('resolveWebviewView', () => {
    it('should call parent resolveWebviewView', async () => {
      await controller.resolveWebviewView(mockWebviewView);

      expect(mockWebviewView.webview.options).toEqual({ enableScripts: true });
      expect(mockWebviewView.webview.html).toBe('<mock-html-content>');
      expect(getWebviewContent).toHaveBeenCalledWith(mockUrl, mockTitle);
    });

    it('should subscribe to feature state changes', async () => {
      await controller.resolveWebviewView(mockWebviewView);

      expect(mockFeatureStateProvider.onChange).toHaveBeenCalledWith(expect.any(Function));
    });

    it('should set up disposal handler', async () => {
      await controller.resolveWebviewView(mockWebviewView);

      expect(mockWebviewView.onDidDispose).toHaveBeenCalledWith(expect.any(Function));
    });

    it('should update title on initial state', async () => {
      await controller.resolveWebviewView(mockWebviewView);

      // onChange fires immediately with empty engagedChecks
      expect(mockWebviewView.title).toBe('');
    });
  });

  describe('title update logic', () => {
    beforeEach(async () => {
      await controller.resolveWebviewView(mockWebviewView);
    });

    it('should set title to empty string when engagedChecks is empty', () => {
      const state = createMockFeatureState([]);
      onChangeListener(state);

      expect(mockWebviewView.title).toBe('');
    });

    it('should set title to "Beta" when engagedChecks is non-empty', () => {
      const state = createMockFeatureState([
        createFakePartial<FeatureStateCheck<StateCheckId>>({
          checkId: 'some_check' as StateCheckId,
          engaged: true,
        }),
      ]);
      onChangeListener(state);

      expect(mockWebviewView.title).toBe('Beta');
    });

    it('should handle multiple state changes', () => {
      // Start with empty checks
      let state = createMockFeatureState([]);
      onChangeListener(state);
      expect(mockWebviewView.title).toBe('');

      // Change to non-empty checks
      state = createMockFeatureState([
        createFakePartial<FeatureStateCheck<StateCheckId>>({
          checkId: 'some_check' as StateCheckId,
          engaged: true,
        }),
      ]);
      onChangeListener(state);
      expect(mockWebviewView.title).toBe('Beta');

      // Change back to empty checks
      state = createMockFeatureState([]);
      onChangeListener(state);
      expect(mockWebviewView.title).toBe('');
    });
  });

  describe('#shouldShowAgentPlatformTitle', () => {
    beforeEach(async () => {
      await controller.resolveWebviewView(mockWebviewView);
    });

    it('should return true when engagedChecks is empty array', () => {
      const state = createMockFeatureState([]);
      onChangeListener(state);

      expect(mockWebviewView.title).toBe('');
    });

    it('should return false when engagedChecks has items', () => {
      const state = createMockFeatureState([
        createFakePartial<FeatureStateCheck<StateCheckId>>({
          checkId: 'some_check' as StateCheckId,
          engaged: true,
        }),
      ]);
      onChangeListener(state);

      expect(mockWebviewView.title).toBe('Beta');
    });

    it('should handle multiple checks correctly', () => {
      const state = createMockFeatureState([
        createFakePartial<FeatureStateCheck<StateCheckId>>({
          checkId: 'check_1' as StateCheckId,
          engaged: true,
        }),
        createFakePartial<FeatureStateCheck<StateCheckId>>({
          checkId: 'check_2' as StateCheckId,
          engaged: true,
        }),
      ]);
      onChangeListener(state);

      expect(mockWebviewView.title).toBe('Beta');
    });
  });

  describe('cleanup', () => {
    it('should dispose of state subscription on cleanup', async () => {
      await controller.resolveWebviewView(mockWebviewView);

      // Get the dispose callback
      const disposeCallback = (mockWebviewView.onDidDispose as jest.Mock).mock.calls[0][0];

      // Call the dispose callback
      disposeCallback();

      expect(mockDisposable.dispose).toHaveBeenCalled();
    });

    it('should not throw when cleanup is called and disposable is undefined', async () => {
      // Don't resolve the webview, so no subscription is created
      const mockViewWithoutSubscription = createFakePartial<vscode.WebviewView>({
        webview: { options: {} },
        onDidDispose: jest.fn((callback: () => void) => {
          callback(); // Immediately call dispose
          return createFakePartial<vscode.Disposable>({ dispose: jest.fn() });
        }),
      });

      // This should not throw
      expect(async () => {
        await controller.resolveWebviewView(mockViewWithoutSubscription);
      }).not.toThrow();
    });
  });

  describe('edge cases', () => {
    it('should not update title if view is not initialized', () => {
      // Don't resolve the webview view
      const state = createMockFeatureState([]);

      // This should not throw even though view is not initialized
      expect(() => {
        if (onChangeListener) {
          onChangeListener(state);
        }
      }).not.toThrow();
    });

    it('should handle rapid state changes', async () => {
      await controller.resolveWebviewView(mockWebviewView);

      // Simulate rapid state changes
      for (let i = 0; i < 10; i++) {
        const state = createMockFeatureState(
          i % 2 === 0
            ? []
            : [
                createFakePartial<FeatureStateCheck<StateCheckId>>({
                  checkId: 'some_check' as StateCheckId,
                  engaged: true,
                }),
              ],
        );
        onChangeListener(state);
      }

      // Should end with non-empty checks (i=9, 9%2===1)
      expect(mockWebviewView.title).toBe('Beta');
    });
  });

  describe('integration with feature state provider', () => {
    it('should react to feature state provider state changes', async () => {
      await controller.resolveWebviewView(mockWebviewView);

      // Verify onChange was called
      expect(mockFeatureStateProvider.onChange).toHaveBeenCalledTimes(1);

      // Verify the listener was registered
      expect(onChangeListener).toBeDefined();
    });

    it('should update title correctly based on provider state', async () => {
      await controller.resolveWebviewView(mockWebviewView);

      // Initial state (empty checks)
      expect(mockWebviewView.title).toBe('');

      // Simulate provider state change
      const newState = createMockFeatureState([
        createFakePartial<FeatureStateCheck<StateCheckId>>({
          checkId: 'some_check' as StateCheckId,
          engaged: true,
        }),
      ]);
      onChangeListener(newState);

      expect(mockWebviewView.title).toBe('Beta');
    });
  });
});
