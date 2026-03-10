import * as vscode from 'vscode';
import { getGitLabService } from '../gitlab/get_gitlab_service';
import { approveMr } from '../gitlab/api/approve_mr';
import { unapproveMr } from '../gitlab/api/unapprove_mr';
import { mrApprovalsService } from '../gitlab/mr_approvals_service';
import { refreshSidebarTrees } from '../tree_view/sidebar_refresh';
import { MrItemModel } from '../tree_view/items/mr_item_model';

const mutateApproval = async (
  mrItemModel: MrItemModel,
  title: string,
  requestBuilder: (mr: RestMr) => ReturnType<typeof approveMr>,
): Promise<void> => {
  const { mr, projectInRepository } = mrItemModel;

  await vscode.window.withProgress(
    { location: vscode.ProgressLocation.Notification, title },
    async () => {
      await getGitLabService(projectInRepository).fetchFromApi(requestBuilder(mr));
      mrApprovalsService.invalidateMr(projectInRepository, mr);
      await refreshSidebarTrees();
    },
  );
};

export const approveMergeRequest = async (mrItemModel: MrItemModel): Promise<void> => {
  await mutateApproval(mrItemModel, `Approving ${mrItemModel.mr.references.full}`, approveMr);
};

export const unapproveMergeRequest = async (mrItemModel: MrItemModel): Promise<void> => {
  await mutateApproval(
    mrItemModel,
    `Removing approval for ${mrItemModel.mr.references.full}`,
    unapproveMr,
  );
};
