import * as vscode from 'vscode';
import { log } from '../log';
import SpyInstance = jest.SpyInstance;
import { createExtensionContext, gitlabPlatformForProject } from '../test_utils/entities';
import { createFakePartial } from '../test_utils/create_fake_partial';
import { CodeSuggestionsStateManager } from '../code_suggestions/code_suggestions_state_manager';
import { GitLabPlatformManager } from '../platform/gitlab_platform';
import { GitLabPlatformManagerForCodeSuggestions } from '../code_suggestions/gitlab_platform_manager_for_code_suggestions';
import { MinimumGitLabVersionPolicy } from './minimal_gitlab_version_policy';
import { ApiRequest } from '../platform/web_ide';
import { DO_NOT_SHOW_CODE_SUGGESTIONS_VERSION_WARNING } from '../constants';

describe('Check code suggestions version match for the selected account instance', () => {
  let context: any;
  let getVersionMock: SpyInstance<Promise<unknown>, [request: ApiRequest<unknown>], any>;

  const platformManager = createFakePartial<GitLabPlatformManager>({
    onAccountChange: jest.fn(),
  });
  let onDidChangeConfigurationListener: (e: vscode.ConfigurationChangeEvent) => any;

  jest.mocked(vscode.workspace.onDidChangeConfiguration).mockImplementation(listener => {
    onDidChangeConfigurationListener = listener;

    return {
      dispose: () => {},
    };
  });

  const suggestionsPlatformManager = createFakePartial<GitLabPlatformManagerForCodeSuggestions>({
    getGitLabPlatform: jest.fn().mockResolvedValue(gitlabPlatformForProject),
  });
  const stateManager = createFakePartial<CodeSuggestionsStateManager>({
    setDisabled: jest.fn(),
    isDisabledByUser: jest.fn(),
  });

  beforeEach(async () => {
    context = createExtensionContext();

    getVersionMock = jest.spyOn(gitlabPlatformForProject, 'fetchFromApi').mockResolvedValue({});

    jest.spyOn(log, 'warn');
    vscode.window.showWarningMessage = jest.fn();

    // eslint-disable-next-line no-new
    new MinimumGitLabVersionPolicy(
      platformManager,
      suggestionsPlatformManager,
      context,
      stateManager,
    );
  });

  it('does not do version check when the code suggestions are disabled by user ', async () => {
    (stateManager.isDisabledByUser as jest.Mock).mockReturnValue(true);
    await onDidChangeConfigurationListener(createFakePartial<vscode.ConfigurationChangeEvent>({}));
    expect(suggestionsPlatformManager.getGitLabPlatform).not.toHaveBeenCalled();
  });

  describe('when code suggestions are not disabled by user', () => {
    beforeEach(() => {
      (stateManager.isDisabledByUser as jest.Mock).mockReturnValue(false);
    });

    it.each`
      version
      ${'16.8.0'}
      ${'16.9.3'}
      ${'16.9.0-pre'}
      ${'16.9.0-pre-1'}
      ${'16.12.4'}
      ${'20.0.0'}
      ${'abc16.8def'}
    `('does not show error notification when version is $version', async ({ version }) => {
      getVersionMock.mockResolvedValue({ version });
      await onDidChangeConfigurationListener(
        createFakePartial<vscode.ConfigurationChangeEvent>({}),
      );
      expect(vscode.window.showWarningMessage).not.toHaveBeenCalled();
    });

    it(`shows error notification and disables code suggestions when version is below 16.8`, async () => {
      getVersionMock.mockResolvedValue({ version: '16.7.1' });

      await onDidChangeConfigurationListener(
        createFakePartial<vscode.ConfigurationChangeEvent>({}),
      );
      expect(vscode.window.showWarningMessage).toHaveBeenCalled();
      expect(stateManager.setDisabled).toHaveBeenCalledWith(true);
    });

    it('stores user preference for not showing the warning', async () => {
      getVersionMock.mockResolvedValue({ version: '16.7.1' });

      (vscode.window.showWarningMessage as jest.Mock).mockResolvedValue('Do not show again');

      await onDidChangeConfigurationListener(
        createFakePartial<vscode.ConfigurationChangeEvent>({}),
      );

      expect(context.globalState.get(DO_NOT_SHOW_CODE_SUGGESTIONS_VERSION_WARNING)).toStrictEqual({
        [gitlabPlatformForProject.account.instanceUrl]: true,
      });
    });

    it('does not show the warning if user said they do not want to see it but disabled code suggestions', async () => {
      getVersionMock.mockResolvedValue({ version: '16.7.1' });
      await context.globalState.update(DO_NOT_SHOW_CODE_SUGGESTIONS_VERSION_WARNING, {
        [gitlabPlatformForProject.account.instanceUrl]: true,
      });

      await onDidChangeConfigurationListener(
        createFakePartial<vscode.ConfigurationChangeEvent>({}),
      );

      expect(vscode.window.showWarningMessage).not.toHaveBeenCalled();
      expect(stateManager.setDisabled).toHaveBeenCalledWith(true);
    });
  });
});
