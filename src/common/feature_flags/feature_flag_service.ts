import * as vscode from 'vscode';
import { gql } from 'graphql-request';
import { log } from '../log';
import { CONFIG_NAMESPACE } from '../constants';
import { GraphQLRequest } from '../platform/web_ide';
import { GitLabPlatformManager, GitLabPlatformForAccount } from '../platform/gitlab_platform';
import { getExtensionConfiguration } from '../utils/extension_configuration';
import { FEATURE_FLAGS_DEFAULT_VALUES, FeatureFlag, InstanceFeatureFlag } from './constants';

export { FeatureFlag, InstanceFeatureFlag, FEATURE_FLAGS_DEFAULT_VALUES } from './constants';

export function isEnabled(feature: FeatureFlag): boolean {
  const featureFlagUserPreferences = getExtensionConfiguration().featureFlags;
  const configurationValue = featureFlagUserPreferences[feature];
  const defaultValue = FEATURE_FLAGS_DEFAULT_VALUES[feature];

  return typeof configurationValue === 'boolean' ? configurationValue : defaultValue;
}

const setFeatureFlagContext = (name: string, enabled: boolean) =>
  vscode.commands.executeCommand('setContext', `gitlab.featureFlags.${name}`, enabled);

const queryGetInstanceFlagState = gql`
  query featureFlagsEnabled($name: String!) {
    featureFlagEnabled(name: $name)
  }
`;

const getInstanceFeatureFlagRequest = (
  feature: InstanceFeatureFlag | FeatureFlag,
): GraphQLRequest<InstanceFeatureFlagStateResponseType> => {
  return {
    type: 'graphql',
    query: queryGetInstanceFlagState,
    variables: {
      name: feature,
    },
  };
};

export type InstanceFeatureFlagStateResponseType = {
  featureFlagEnabled: boolean;
};

export class FeatureFlagService implements vscode.Disposable {
  #manager: GitLabPlatformManager;

  #disposables: vscode.Disposable[] = [];

  constructor(manager: GitLabPlatformManager) {
    this.#manager = manager;

    this.#disposables.push(
      vscode.workspace.onDidChangeConfiguration(async event => {
        if (event.affectsConfiguration(CONFIG_NAMESPACE)) {
          await this.#updateFeatureFlagContext();
        }
      }),
      this.#manager.onAccountChange(async () => {
        await this.#updateInstanceFeatureFlags();
      }),
    );
  }

  async init() {
    await this.#updateFeatureFlagContext();
    return this;
  }

  async #updateFeatureFlagContext() {
    this.#updateLocalFeatureFlags();
    await this.#updateInstanceFeatureFlags();
  }

  #updateLocalFeatureFlags() {
    Object.values(FeatureFlag).forEach(feature =>
      setFeatureFlagContext(feature, isEnabled(feature)),
    );
  }

  async #updateInstanceFeatureFlags() {
    const instanceFlags = Object.values(InstanceFeatureFlag);
    const platform = await this.#manager?.getForActiveAccount(false);
    if (!platform) {
      // disable all flags
      instanceFlags.forEach(async feature => setFeatureFlagContext(feature, false));
      return;
    }

    await Promise.all(
      instanceFlags.map(async f => {
        const enabled = await this.#isInstanceFlagEnabled(f, platform);
        await setFeatureFlagContext(f, enabled);
      }),
    );
  }

  async #isInstanceFlagEnabled(
    feature: InstanceFeatureFlag,
    platform: GitLabPlatformForAccount,
  ): Promise<boolean> {
    try {
      const { featureFlagEnabled } = await platform.fetchFromApi(
        getInstanceFeatureFlagRequest(feature),
      );
      return featureFlagEnabled;
    } catch (e) {
      log.error(e);
      return false;
    }
  }

  dispose(): void {
    this.#disposables.forEach(ch => ch.dispose());
  }
}
