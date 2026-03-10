import * as vscode from 'vscode';
import { createFakePartial } from '../../common/test_utils/create_fake_partial';
import { GitLabService } from '../gitlab/gitlab_service';
import { getGitLabService } from '../gitlab/get_gitlab_service';
import { mr, projectInRepository } from '../test_utils/entities';
import { MrItemModel } from '../tree_view/items/mr_item_model';
import { mrApprovalsService } from '../gitlab/mr_approvals_service';
import { refreshSidebarTrees } from '../tree_view/sidebar_refresh';
import { approveMergeRequest, unapproveMergeRequest } from './mr_approval';

jest.mock('../gitlab/get_gitlab_service');
jest.mock('../gitlab/mr_approvals_service');
jest.mock('../tree_view/sidebar_refresh');

describe('mr approval commands', () => {
  let mrItemModel: MrItemModel;
  let fetchFromApi: jest.Mock;

  beforeEach(() => {
    mrItemModel = new MrItemModel(mr, projectInRepository);
    fetchFromApi = jest.fn().mockResolvedValue(undefined);
    jest.mocked(getGitLabService).mockReturnValue(
      createFakePartial<GitLabService>({
        fetchFromApi,
      }),
    );
    (vscode.window.withProgress as jest.Mock).mockImplementation((_, task) => task());
  });

  afterEach(() => {
    jest.resetAllMocks();
  });

  it('approves merge request and refreshes sidebar state', async () => {
    await approveMergeRequest(mrItemModel);

    expect(fetchFromApi).toHaveBeenCalledWith({
      type: 'rest',
      method: 'POST',
      path: `/projects/${mr.project_id}/merge_requests/${mr.iid}/approve`,
    });
    expect(mrApprovalsService.invalidateMr).toHaveBeenCalledWith(projectInRepository, mr);
    expect(refreshSidebarTrees).toHaveBeenCalled();
  });

  it('unapproves merge request and refreshes sidebar state', async () => {
    await unapproveMergeRequest(mrItemModel);

    expect(fetchFromApi).toHaveBeenCalledWith({
      type: 'rest',
      method: 'POST',
      path: `/projects/${mr.project_id}/merge_requests/${mr.iid}/unapprove`,
    });
    expect(mrApprovalsService.invalidateMr).toHaveBeenCalledWith(projectInRepository, mr);
    expect(refreshSidebarTrees).toHaveBeenCalled();
  });
});
