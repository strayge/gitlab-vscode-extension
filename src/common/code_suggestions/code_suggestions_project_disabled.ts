import * as vscode from 'vscode';
import { CS_DISABLED_PROJECT_CHECK_INTERVAL } from './constants';
import { getProjectCodeSuggestionsEnabled } from './api/get_project_code_suggestions_enabled';
import { GitLabPlatformForAccount, GitLabPlatformForProject } from '../platform/gitlab_platform';
import { log } from '../log';

interface CacheEntry<T> {
  timestamp: number;
  value: T;
}

type PassiveCache<T> = Record<string, CacheEntry<T>>;

export class GitLabProjectDisabled {
  gitlabProjectDisabledCache: PassiveCache<boolean> = {};

  getGitLabProjectDisabledCache(projectPath: string) {
    const entry = this.gitlabProjectDisabledCache[projectPath];
    if (!entry || entry.timestamp + CS_DISABLED_PROJECT_CHECK_INTERVAL < Date.now()) {
      return undefined;
    }
    return this.gitlabProjectDisabledCache[projectPath].value;
  }

  updateGitLabProjectDisabledCache(projectPath: string, newValue: boolean) {
    this.gitlabProjectDisabledCache[projectPath] = {
      timestamp: Date.now(),
      value: newValue,
    };
  }

  async checkIfGitLabProjectDisabled(
    platform: GitLabPlatformForProject | GitLabPlatformForAccount | undefined,
    te?: vscode.TextEditor,
  ) {
    let isDisabled = false;

    if (te && platform?.project?.namespaceWithPath) {
      const disabledCache = this.getGitLabProjectDisabledCache(
        platform?.project?.namespaceWithPath,
      );
      if (disabledCache !== undefined) {
        isDisabled = disabledCache;
      } else {
        try {
          await platform.fetchFromApi(
            getProjectCodeSuggestionsEnabled(platform.project.namespaceWithPath),
          );
        } catch (e) {
          if (e?.status === 403) {
            isDisabled = true;
          } else {
            log.debug(
              `Checking if suggestions are disabled for the project ${platform?.project?.namespaceWithPath} failed with: `,
              e,
            );
          }
        }

        this.updateGitLabProjectDisabledCache(platform?.project?.namespaceWithPath, isDisabled);
      }
    }

    return isDisabled;
  }
}
