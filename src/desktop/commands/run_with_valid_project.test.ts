import { projectInRepository } from '../test_utils/entities';
import { getProjectRepository, GitLabProjectRepository } from '../gitlab/gitlab_project_repository';
import { toJobLogUri } from '../ci/job_log_uri';
import { toMergedYamlUri } from '../ci/merged_yaml_uri';
import { createFakePartial } from '../../common/test_utils/create_fake_partial';
import { getRepositoryRootForUri, runWithValidProject } from './run_with_valid_project';

jest.mock('../gitlab/gitlab_project_repository');
jest.mock('../../common/utils/extension_configuration');
jest.mock('../../common/log');

describe('runWithValidProject', () => {
  describe('with valid project', () => {
    beforeEach(() => {
      jest.mocked(getProjectRepository).mockReturnValue(
        createFakePartial<GitLabProjectRepository>({
          getDefaultAndSelectedProjects: jest.fn().mockReturnValue([projectInRepository]),
        }),
      );
    });

    it('injects repository, remote, and GitLab project into the command', async () => {
      const command = jest.fn();

      await runWithValidProject(command)();

      expect(command).toHaveBeenCalledWith(projectInRepository);
    });

    describe('getRepositoryRootForUri', () => {
      it('returns the root for Job Log uri', () => {
        const uri = toJobLogUri('repository root', 1, 1);
        const root = getRepositoryRootForUri(uri);
        expect(root).toEqual('repository root');
      });
      it('returns the root for Merged YAML uri', () => {
        const uri = toMergedYamlUri({
          repositoryRoot: 'repository root',
          path: 'path',
          initial: 'initial',
        });
        const root = getRepositoryRootForUri(uri);
        expect(root).toEqual('repository root');
      });
    });
  });

  describe('without project', () => {
    beforeEach(() => {
      jest.mocked(getProjectRepository).mockReturnValue(
        createFakePartial<GitLabProjectRepository>({
          getDefaultAndSelectedProjects: jest.fn().mockReturnValue([]),
        }),
      );
    });

    it('does not run the command', async () => {
      const command = jest.fn();

      await runWithValidProject(command)();

      expect(command).not.toHaveBeenCalled();
    });
  });
});
