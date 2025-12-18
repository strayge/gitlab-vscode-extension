import { createFakePartial } from '../../common/test_utils/create_fake_partial';
import { projectInRepository } from '../test_utils/entities';
import { gitlabHistoryProvider } from './gitlab_history_provider';
import { getProjectRepository, GitLabProjectRepository } from './gitlab_project_repository';

jest.mock('../gitlab/gitlab_project_repository');

describe('gitlabHistoryProvider', () => {
  beforeEach(() => {
    jest.mocked(getProjectRepository).mockReturnValue(
      createFakePartial<GitLabProjectRepository>({
        getSelectedOrDefaultForRepository: jest.fn().mockReturnValue(projectInRepository),
      }),
    );
  });

  afterEach(() => {
    jest.resetAllMocks();
  });

  it('provides hover commands', async () => {
    const repository = projectInRepository.pointer.repository.rawRepository;
    const result = await gitlabHistoryProvider.provideHoverCommands(repository);
    expect(result).toHaveLength(1);
  });
});
