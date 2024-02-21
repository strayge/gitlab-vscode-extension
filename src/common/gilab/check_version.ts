import * as vscode from 'vscode';
import { DO_NOT_SHOW_VERSION_WARNING, MINIMUM_VERSION } from '../constants';
import { log } from '../log';
import { ifVersionGte } from '../utils/if_version_gte';
import { GitLabPlatformForAccount, GitLabPlatformManager } from '../platform/gitlab_platform';
import { GetRequest } from '../platform/web_ide';

export const versionRequest: GetRequest<{ version: string; enterprise?: boolean }> = {
  type: 'rest',
  method: 'GET',
  path: '/version',
};
export const instanceUrlsWithShownWarnings: Record<string, boolean> = {};

const DO_NOT_SHOW_AGAIN_TEXT = 'Do not show again';

const checkVersion = async (
  platform: GitLabPlatformForAccount,
  context: vscode.ExtensionContext,
): Promise<void> => {
  const resp = await platform.fetchFromApi(versionRequest);
  const version = resp?.version;

  if (!version) {
    return;
  }

  const { instanceUrl } = platform.account;

  if (instanceUrl in instanceUrlsWithShownWarnings) return;

  await ifVersionGte(
    version,
    MINIMUM_VERSION,
    () => undefined,
    async () => {
      const warningMessage = `
        This extension requires GitLab version ${MINIMUM_VERSION} or later.
        GitLab instance located at: ${instanceUrl} is currently using ${version}.
      `;

      log.warn(warningMessage);

      const versionWarningRecords = context.globalState.get<Record<string, boolean>>(
        DO_NOT_SHOW_VERSION_WARNING,
      );

      if (versionWarningRecords?.[instanceUrl]) return;

      instanceUrlsWithShownWarnings[instanceUrl] = true;

      const action = await vscode.window.showErrorMessage(warningMessage, DO_NOT_SHOW_AGAIN_TEXT);

      if (action === DO_NOT_SHOW_AGAIN_TEXT)
        await context.workspaceState.update(DO_NOT_SHOW_VERSION_WARNING, {
          ...versionWarningRecords,
          [instanceUrl]: true,
        });
    },
  );
};

export const checkEveryVersion = async (
  platformManager: GitLabPlatformManager,
  context: vscode.ExtensionContext,
) => {
  const platforms = await platformManager.getForAllAccounts();

  await Promise.all(
    platforms.map(async platform => {
      await checkVersion(platform, context);
    }),
  );
};

export const setupVersionCheck = (
  platformManager: GitLabPlatformManager,
  context: vscode.ExtensionContext,
) => {
  const subscriptions: vscode.Disposable[] = [];
  subscriptions.push(
    platformManager.onAccountChange(() => checkEveryVersion(platformManager, context)),
  );

  return {
    dispose: () => subscriptions.forEach(s => s.dispose()),
  };
};
