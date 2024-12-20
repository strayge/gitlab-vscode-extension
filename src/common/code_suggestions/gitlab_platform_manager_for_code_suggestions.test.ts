import { GitLabPlatformForAccount, GitLabPlatformManager } from '../platform/gitlab_platform';
import {
  account,
  gitlabPlatformForAccount,
  gitlabPlatformForProject,
} from '../test_utils/entities';
import { Account } from '../platform/gitlab_account';
import {
  DuoCodeSuggestionsConfiguration,
  getDuoCodeSuggestionsConfiguration,
  setDuoCodeSuggestionsConfiguration,
} from '../utils/extension_configuration';
import { createFakePartial } from '../test_utils/create_fake_partial';
import { TestLocalFeatureFlagService } from '../feature_flags/test_utils/test_local_feature_flag_service';
import {
  getLocalFeatureFlagService,
  FeatureFlag,
} from '../feature_flags/local_feature_flag_service';
import { GqlCurrentUser } from './api/get_code_suggestions_support';
import { GitLabPlatformManagerForCodeSuggestions } from './gitlab_platform_manager_for_code_suggestions';

jest.mock('../feature_flags/local_feature_flag_service');
jest.mock('../utils/extension_configuration');

describe('code_suggestions/GitLabPlatformForCodeSuggestions', () => {
  let platformManagerForCodeSuggestions: GitLabPlatformManagerForCodeSuggestions;
  let gitlabPlatformManager: GitLabPlatformManager;
  let ffService: TestLocalFeatureFlagService;

  const buildGitLabPlatformForAccount = (useAccount: Account): GitLabPlatformForAccount => ({
    ...gitlabPlatformForAccount,
    account: useAccount,
    fetchFromApi: jest.fn().mockResolvedValueOnce({
      currentUser: {
        ide: {
          codeSuggestionsEnabled: false,
        },
      },
    }),
  });

  beforeEach(() => {
    ffService = new TestLocalFeatureFlagService({ [FeatureFlag.SingleAccount]: false });
    jest.mocked(getLocalFeatureFlagService).mockReturnValue(ffService);
    gitlabPlatformManager = createFakePartial<GitLabPlatformManager>({
      getForActiveProject: jest.fn(),
      getForActiveAccount: jest.fn(),
      getForAllAccounts: jest.fn(),
      onAccountChange: jest.fn().mockReturnValue({ dispose: () => {} }),
    });

    platformManagerForCodeSuggestions = new GitLabPlatformManagerForCodeSuggestions(
      gitlabPlatformManager,
    );

    jest.mocked(getDuoCodeSuggestionsConfiguration).mockReturnValueOnce(
      createFakePartial<DuoCodeSuggestionsConfiguration>({
        enabled: true,
      }),
    );
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('with single account FF enabled', () => {
    beforeEach(() => {
      ffService.setFlags({ [FeatureFlag.SingleAccount]: true });
      jest
        .mocked(gitlabPlatformManager.getForActiveProject)
        .mockResolvedValue(gitlabPlatformForProject);
      jest
        .mocked(gitlabPlatformManager.getForActiveAccount)
        .mockResolvedValue(gitlabPlatformForAccount);
    });

    it('tries to return project platform first', async () => {
      const platform = await platformManagerForCodeSuggestions.getGitLabPlatform();

      expect(platform).toBe(gitlabPlatformForProject);
    });

    it('returns account platform if project platform does not exist', async () => {
      jest.mocked(gitlabPlatformManager.getForActiveProject).mockResolvedValue(undefined);

      const platform = await platformManagerForCodeSuggestions.getGitLabPlatform();

      expect(platform).toBe(gitlabPlatformForAccount);
    });
  });

  describe('when an active project is available', () => {
    beforeEach(() => {
      jest
        .mocked(gitlabPlatformManager.getForActiveProject)
        .mockResolvedValueOnce(gitlabPlatformForProject);
    });

    it('returns a gitlab platform for the active project', async () => {
      expect(await platformManagerForCodeSuggestions.getGitLabPlatform()).toBe(
        gitlabPlatformForProject,
      );
    });
  });

  describe('when an active project is not available', () => {
    beforeEach(() => {
      jest.mocked(gitlabPlatformManager.getForActiveProject).mockResolvedValueOnce(undefined);
    });

    describe('when no gitlab account is available', () => {
      beforeEach(() => {
        jest.mocked(gitlabPlatformManager.getForAllAccounts).mockResolvedValueOnce([]);
      });

      it('returns undefined', async () => {
        expect(await platformManagerForCodeSuggestions.getGitLabPlatform()).toBe(undefined);
      });
    });

    describe('when a single gitlab account is available', () => {
      let customGitlabPlatformForAccount: GitLabPlatformForAccount;

      beforeEach(() => {
        customGitlabPlatformForAccount = buildGitLabPlatformForAccount(account);

        jest
          .mocked(gitlabPlatformManager.getForAllAccounts)
          .mockResolvedValueOnce([customGitlabPlatformForAccount]);
      });

      it('returns gitlab platform for that account', async () => {
        expect(await platformManagerForCodeSuggestions.getGitLabPlatform()).toBe(
          customGitlabPlatformForAccount,
        );
      });
    });

    describe('when multiple gitlab accounts are available', () => {
      let firstGitlabPlatformForAccount: GitLabPlatformForAccount;
      let secondGitLabPlatformForAccount: GitLabPlatformForAccount;

      beforeEach(() => {
        firstGitlabPlatformForAccount = buildGitLabPlatformForAccount({
          ...account,
          username: 'first-account',
        });
        secondGitLabPlatformForAccount = buildGitLabPlatformForAccount({
          ...account,
          username: 'second-account',
        });

        jest
          .mocked(gitlabPlatformManager.getForAllAccounts)
          .mockResolvedValueOnce([firstGitlabPlatformForAccount, secondGitLabPlatformForAccount]);
      });

      describe('when the user has a preferred gitlab account', () => {
        let gitlabPlatformForPreferredAccount: GitLabPlatformForAccount;

        beforeEach(() => {
          gitlabPlatformForPreferredAccount = firstGitlabPlatformForAccount;

          jest
            .mocked(getDuoCodeSuggestionsConfiguration)
            .mockReset()
            .mockReturnValueOnce(
              createFakePartial<DuoCodeSuggestionsConfiguration>({
                enabled: true,
                preferredAccount: gitlabPlatformForPreferredAccount.account?.username,
              }),
            );
        });

        it('returns the preferred account', async () => {
          expect(await platformManagerForCodeSuggestions.getGitLabPlatform()).toBe(
            gitlabPlatformForPreferredAccount,
          );
        });
      });

      describe('when the user does not have a preferred account', () => {
        describe('when an account has code suggestions enabled', () => {
          beforeEach(() => {
            // the account with code suggestions enabled
            jest
              .mocked(secondGitLabPlatformForAccount.fetchFromApi<{ currentUser: GqlCurrentUser }>)
              .mockReset()
              .mockResolvedValueOnce({
                currentUser: {
                  ide: {
                    codeSuggestionsEnabled: true,
                  },
                },
              });
          });

          it('returns account with code suggestions enabled', async () => {
            expect(await platformManagerForCodeSuggestions.getGitLabPlatform()).toBe(
              secondGitLabPlatformForAccount,
            );
          });

          it('saves account in the preferredAccount setting', async () => {
            await platformManagerForCodeSuggestions.getGitLabPlatform();

            expect(setDuoCodeSuggestionsConfiguration).toHaveBeenCalledWith({
              preferredAccount: secondGitLabPlatformForAccount.account?.username,
            });
          });
        });

        describe('when no account has code suggestions enabled', () => {
          it('returns undefined', async () => {
            expect(await platformManagerForCodeSuggestions.getGitLabPlatform()).toBe(undefined);
          });
        });
      });
    });
  });
});
