import { TreeItemCheckboxState } from 'vscode';
import { createFakePartial } from '../../common/test_utils/create_fake_partial';
import { ExtensionState } from '../extension_state';
import { gitExtensionWrapper } from '../git/git_extension_wrapper';
import { getProjectRepository, GitLabProjectRepository } from '../gitlab/gitlab_project_repository';
import { ReviewedFilesService } from '../review/reviewed_files';
import { DISCUSSION_STATE_NONE } from '../constants';
import { ChangedFileItem } from './items/changed_file_item';
import { gitRepository, mr, mrVersion, projectInRepository } from '../test_utils/entities';
import { InMemoryMemento } from '../../../test/integration/test_infrastructure/in_memory_memento';
import { IssuableDataProvider } from './issuable_data_provider';
import { ItemModel } from './items/item_model';

jest.mock('../gitlab/gitlab_project_repository');

describe('Issuable Data Provider', () => {
  let provider: IssuableDataProvider;
  let reviewedFilesService: ReviewedFilesService;

  beforeEach(() => {
    jest.mocked(getProjectRepository).mockReturnValue(
      createFakePartial<GitLabProjectRepository>({
        onProjectChange: jest.fn(),
      }),
    );
    reviewedFilesService = new ReviewedFilesService(new InMemoryMemento());
    provider = new IssuableDataProvider(
      createFakePartial<ExtensionState>({ isValid: () => true, onDidChangeValid: jest.fn() }),
      reviewedFilesService,
    );
  });

  it('returns empty array when there are no repositories', async () => {
    jest.spyOn(gitExtensionWrapper, 'gitRepositories', 'get').mockReturnValue([]);
    expect(await provider.getChildren(undefined)).toEqual([]);
  });

  it('returns an error item if the repository does not contain GitLab project', async () => {
    jest.spyOn(gitExtensionWrapper, 'gitRepositories', 'get').mockReturnValue([gitRepository]);
    jest.mocked(getProjectRepository).mockReturnValue(
      createFakePartial<GitLabProjectRepository>({
        getSelectedOrDefaultForRepository: jest.fn().mockReturnValue(undefined),
        repositoryHasAmbiguousProjects: jest.fn().mockReturnValue(false),
        onProjectChange: jest.fn(),
      }),
    );
    const children = await provider.getChildren(undefined);
    const firstChild = children[0];
    expect(children.length).toBe(1);
    if (firstChild instanceof ItemModel) {
      throw new Error('firstChild should not be an ItemModel');
    }
    expect(firstChild.label).toMatch(/no GitLab project/);
  });

  it('persists checkbox changes for MR list changed files', async () => {
    const changedItem = new ChangedFileItem(
      mr,
      mrVersion,
      mrVersion.diffs[0],
      projectInRepository.pointer.repository.rootFsPath,
      () => DISCUSSION_STATE_NONE,
      true,
      false,
      projectInRepository,
    );

    await provider.onDidChangeCheckboxState({
      items: [[changedItem, TreeItemCheckboxState.Checked]],
    } as never);

    expect(
      reviewedFilesService.getReviewedState(projectInRepository, mr, mrVersion.diffs[0])?.reviewed,
    ).toBe(true);
  });

});
