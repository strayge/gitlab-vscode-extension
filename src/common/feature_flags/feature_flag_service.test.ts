import * as vscode from 'vscode';
import {
  ExtensionConfiguration,
  getExtensionConfiguration,
} from '../utils/extension_configuration';
import { createFakePartial } from '../test_utils/create_fake_partial';
import { GitLabPlatformManager } from '../platform/gitlab_platform';
import { gitlabPlatformForAccount } from '../test_utils/entities';
import {
  FeatureFlagService,
  isEnabled,
  FeatureFlag,
  InstanceFeatureFlag,
  FEATURE_FLAGS_DEFAULT_VALUES,
} from './feature_flag_service';

jest.mock('../utils/extension_configuration');

const waitForPromises = () => new Promise(process.nextTick);

describe('feature_flags/index', () => {
  let featureFlagService: FeatureFlagService;
  let platformManager: GitLabPlatformManager | null;

  const mockExtensionConfiguration = (featureFlags = {}) => {
    jest.mocked(getExtensionConfiguration).mockReturnValue(
      createFakePartial<ExtensionConfiguration>({
        debug: false,
        featureFlags,
        ignoreCertificateErrors: false,
        customQueries: [],
      }),
    );
  };

  const createPlatformManager = (apiMock = jest.fn()) => {
    return createFakePartial<GitLabPlatformManager>({
      onAccountChange: jest.fn(),
      getForActiveAccount: jest.fn().mockReturnValue({
        ...gitlabPlatformForAccount,
        fetchFromApi: apiMock,
      }),
    });
  };

  afterEach(() => {
    platformManager = null;
  });

  describe('isEnabled', () => {
    it.each`
      configurationValue | defaultValue | enabled
      ${undefined}       | ${true}      | ${true}
      ${undefined}       | ${false}     | ${false}
      ${true}            | ${true}      | ${true}
      ${true}            | ${false}     | ${true}
      ${false}           | ${true}      | ${false}
      ${false}           | ${false}     | ${false}
    `(
      'returns $outcome when config = $configurationValue && default = $defaultValue',
      ({ configurationValue, defaultValue, enabled }) => {
        mockExtensionConfiguration({ [FeatureFlag.TestFlag]: configurationValue });
        FEATURE_FLAGS_DEFAULT_VALUES[FeatureFlag.TestFlag] = defaultValue;

        expect(isEnabled(FeatureFlag.TestFlag)).toBe(enabled);
      },
    );
  });

  describe('FeatureFlagService', () => {
    it('sets a special context with both the local and instance-level feature flag state', async () => {
      mockExtensionConfiguration({ [FeatureFlag.TestFlag]: true });
      platformManager = createPlatformManager();
      featureFlagService = new FeatureFlagService(platformManager);
      await featureFlagService.init();

      Object.values(FeatureFlag).forEach(feature => {
        expect(vscode.commands.executeCommand).toHaveBeenCalledWith(
          'setContext',
          `gitlab.featureFlags.${feature}`,
          isEnabled(feature as FeatureFlag),
        );
      });
    });

    it('sets a special context with instance-level feature flag state', async () => {
      mockExtensionConfiguration({ [FeatureFlag.TestFlag]: true });
      platformManager = createPlatformManager(
        jest.fn().mockResolvedValue({
          featureFlagEnabled: 'blah-blah',
        }),
      );
      featureFlagService = new FeatureFlagService(platformManager);
      await featureFlagService.init();
      await waitForPromises();

      Object.values(InstanceFeatureFlag).forEach(feature => {
        expect(vscode.commands.executeCommand).toHaveBeenCalledWith(
          'setContext',
          `gitlab.featureFlags.${feature}`,
          'blah-blah',
        );
      });
    });

    describe('when a feature flag setting changes', () => {
      let onDidChangeConfigurationListener: (e: vscode.ConfigurationChangeEvent) => unknown;

      beforeEach(() => {
        jest.mocked(vscode.workspace.onDidChangeConfiguration).mockImplementationOnce(listener => {
          onDidChangeConfigurationListener = listener;

          return { dispose: () => {} };
        });
      });

      it('updates the special feature flag context', async () => {
        mockExtensionConfiguration();
        platformManager = createPlatformManager();
        featureFlagService = new FeatureFlagService(platformManager);
        await featureFlagService.init();

        mockExtensionConfiguration({ [FeatureFlag.TestFlag]: true });

        onDidChangeConfigurationListener({ affectsConfiguration: () => true });

        expect(vscode.commands.executeCommand).toHaveBeenCalledWith(
          'setContext',
          `gitlab.featureFlags.${FeatureFlag.TestFlag}`,
          true,
        );

        mockExtensionConfiguration({ [FeatureFlag.TestFlag]: false });

        onDidChangeConfigurationListener({ affectsConfiguration: () => true });

        expect(vscode.commands.executeCommand).toHaveBeenCalledWith(
          'setContext',
          `gitlab.featureFlags.${FeatureFlag.TestFlag}`,
          false,
        );
      });
    });

    describe('when an account changes', () => {
      it('updates the instance-level feature flag context but not the local', async () => {
        mockExtensionConfiguration();
        platformManager = createPlatformManager(
          jest.fn().mockResolvedValue({
            featureFlagEnabled: 'alpha-beta',
          }),
        );
        featureFlagService = new FeatureFlagService(platformManager);
        await featureFlagService.init();

        vscode.commands.executeCommand = jest.fn();

        await jest.mocked(platformManager.onAccountChange).mock.calls[0][0]();

        await waitForPromises();

        Object.values(InstanceFeatureFlag).forEach(feature => {
          expect(vscode.commands.executeCommand).toHaveBeenCalledWith(
            'setContext',
            `gitlab.featureFlags.${feature}`,
            'alpha-beta',
          );
        });

        Object.values(FeatureFlag).forEach(feature => {
          expect(vscode.commands.executeCommand).not.toHaveBeenCalledWith(
            'setContext',
            `gitlab.featureFlags.${feature}`,
            isEnabled(feature as FeatureFlag),
          );
        });
      });
    });
  });
});
