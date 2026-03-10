import { createFakeFetchFromApi } from '../../common/test_utils/create_fake_fetch_from_api';
import { createFakePartial } from '../../common/test_utils/create_fake_partial';
import { FetchError } from '../../common/errors/fetch_error';
import { currentUserRequest } from '../../common/gitlab/api/get_current_user';
import { mr, projectInRepository, user } from '../test_utils/entities';
import { getMrApprovals } from './api/get_mr_approvals';
import { getGitLabServiceForAccount } from './get_gitlab_service';
import { GitLabService } from './gitlab_service';
import { MrApprovalsService } from './mr_approvals_service';

jest.mock('./get_gitlab_service');

describe('MrApprovalsService', () => {
  let service: MrApprovalsService;

  beforeEach(() => {
    service = new MrApprovalsService();
  });

  afterEach(() => {
    service.clear();
  });

  it('creates approval summary from approved_by and current user', async () => {
    jest.mocked(getGitLabServiceForAccount).mockReturnValue(
      createFakePartial<GitLabService>({
        fetchFromApi: createFakeFetchFromApi(
          {
            request: getMrApprovals(mr),
            response: {
              approved_by: [
                { user, approved_at: '2024-01-01T00:00:00Z' },
                {
                  user: { ...user, id: 999, username: 'reviewer' },
                  approved_at: '2024-01-02T00:00:00Z',
                },
              ],
              approvals_left: 0,
              approvals_required: 2,
            },
          },
          { request: currentUserRequest, response: user },
        ),
      }),
    );

    await expect(service.getApprovalSummary(projectInRepository, mr)).resolves.toEqual({
      count: 2,
      approvedByCurrentUser: true,
    });
  });

  it('returns current-user negative state when user has not approved', async () => {
    jest.mocked(getGitLabServiceForAccount).mockReturnValue(
      createFakePartial<GitLabService>({
        fetchFromApi: createFakeFetchFromApi(
          {
            request: getMrApprovals(mr),
            response: {
              approved_by: [
                {
                  user: { ...user, id: 999, username: 'reviewer' },
                  approved_at: '2024-01-02T00:00:00Z',
                },
              ],
              approvals_left: 1,
              approvals_required: 2,
            },
          },
          { request: currentUserRequest, response: user },
        ),
      }),
    );

    await expect(service.getApprovalSummary(projectInRepository, mr)).resolves.toEqual({
      count: 1,
      approvedByCurrentUser: false,
    });
  });

  it('reuses cached requests', async () => {
    const fetchFromApi = createFakeFetchFromApi(
      {
        request: getMrApprovals(mr),
        response: { approved_by: [], approvals_left: 0, approvals_required: 0 },
      },
      { request: currentUserRequest, response: user },
    );
    const fetchFromApiSpy = jest.fn(fetchFromApi);
    jest.mocked(getGitLabServiceForAccount).mockReturnValue(
      createFakePartial<GitLabService>({
        fetchFromApi: fetchFromApiSpy as GitLabService['fetchFromApi'],
      }),
    );

    await service.getApprovalSummary(projectInRepository, mr);
    await service.getApprovalSummary(projectInRepository, mr);

    expect(fetchFromApiSpy).toHaveBeenCalledTimes(2);
  });

  it('returns undefined for unsupported approvals endpoint', async () => {
    const response = createFakePartial<Response>({ status: 403, url: 'https://gitlab.test' });
    const fetchFromApi = jest.fn(async request => {
      if (request === currentUserRequest) return user;
      throw new FetchError(response, 'resource');
    });
    jest.mocked(getGitLabServiceForAccount).mockReturnValue(
      createFakePartial<GitLabService>({
        fetchFromApi: fetchFromApi as GitLabService['fetchFromApi'],
      }),
    );

    await expect(service.getApprovalSummary(projectInRepository, mr)).resolves.toBeUndefined();
  });
});
