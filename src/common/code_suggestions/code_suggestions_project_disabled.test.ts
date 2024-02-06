import * as vscode from 'vscode';
import { GitLabPlatformForProject } from '../platform/gitlab_platform';
import { createFakePartial } from '../test_utils/create_fake_partial';
import { GitLabProjectDisabled } from './code_suggestions_project_disabled';
import { ResponseError } from '../platform/web_ide';

describe('gitlab project disabled cache', () => {
  const gitlabProjectDisabled = new GitLabProjectDisabled();
  const platform = createFakePartial<GitLabPlatformForProject>({
    project: { namespaceWithPath: 'test' },
    fetchFromApi: jest.fn(() => {
      throw createFakePartial<ResponseError>({ status: 403 });
    }),
  });
  const te = createFakePartial<vscode.TextEditor>({ document: { languageId: 'javascript' } });

  it('will cache the disabled status', () => {
    gitlabProjectDisabled.updateGitLabProjectDisabledCache('test', true);

    expect(gitlabProjectDisabled.getGitLabProjectDisabledCache('test')).toBe(true);
  });

  it('will handle the error if the API is unauthorized', async () => {
    expect(await gitlabProjectDisabled.checkIfGitLabProjectDisabled(platform, te)).toBeTruthy();
  });

  it('will not call the API if the result is cached', async () => {
    gitlabProjectDisabled.updateGitLabProjectDisabledCache(
      platform.project.namespaceWithPath,
      true,
    );

    await gitlabProjectDisabled.checkIfGitLabProjectDisabled(platform, te);
    expect(platform.fetchFromApi).toHaveBeenCalledTimes(0);
  });
});
