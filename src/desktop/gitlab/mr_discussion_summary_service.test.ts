import { createFakePartial } from '../../common/test_utils/create_fake_partial';
import {
  discussionOnDiff,
  multipleNotes,
  systemNote,
} from '../../../test/integration/fixtures/graphql/discussions';
import { mr, projectInRepository } from '../test_utils/entities';
import { getGitLabService } from './get_gitlab_service';
import { GitLabService } from './gitlab_service';
import { MrDiscussionSummaryService } from './mr_discussion_summary_service';

jest.mock('./get_gitlab_service');

describe('MrDiscussionSummaryService', () => {
  let service: MrDiscussionSummaryService;

  beforeEach(() => {
    service = new MrDiscussionSummaryService();
  });

  afterEach(() => {
    service.clear();
  });

  it('uses MR discussion count fields when available', async () => {
    jest.mocked(getGitLabService).mockReturnValue(
      createFakePartial<GitLabService>({
        fetchFromApi: jest.fn().mockResolvedValue({
          project: {
            mergeRequest: {
              resolvedDiscussionsCount: 17,
              resolvableDiscussionsCount: 21,
            },
          },
        }),
      }),
    );

    await expect(service.getDiscussionSummary(projectInRepository, mr)).resolves.toEqual({
      resolvedCount: 17,
      totalCount: 21,
    });
  });

  it('falls back to discussion scan when count fields cannot be fetched', async () => {
    jest.mocked(getGitLabService).mockReturnValue(
      createFakePartial<GitLabService>({
        fetchFromApi: jest.fn().mockRejectedValue(new Error('unsupported field')),
        getDiscussions: jest
          .fn()
          .mockResolvedValue([multipleNotes, { ...discussionOnDiff, resolved: true }, systemNote]),
      }),
    );

    await expect(service.getDiscussionSummary(projectInRepository, mr)).resolves.toEqual({
      resolvedCount: 1,
      totalCount: 2,
    });
  });

  it('reuses cached requests', async () => {
    const fetchFromApi = jest.fn().mockResolvedValue({
      project: {
        mergeRequest: {
          resolvedDiscussionsCount: 1,
          resolvableDiscussionsCount: 1,
        },
      },
    });
    jest.mocked(getGitLabService).mockReturnValue(
      createFakePartial<GitLabService>({
        fetchFromApi,
      }),
    );

    await service.getDiscussionSummary(projectInRepository, mr);
    await service.getDiscussionSummary(projectInRepository, mr);

    expect(fetchFromApi).toHaveBeenCalledTimes(1);
  });

  it('returns undefined when discussions cannot be fetched', async () => {
    jest.mocked(getGitLabService).mockReturnValue(
      createFakePartial<GitLabService>({
        fetchFromApi: jest.fn().mockRejectedValue(new Error('boom')),
        getDiscussions: jest.fn().mockRejectedValue(new Error('boom')),
      }),
    );

    await expect(service.getDiscussionSummary(projectInRepository, mr)).resolves.toBeUndefined();
  });
});
