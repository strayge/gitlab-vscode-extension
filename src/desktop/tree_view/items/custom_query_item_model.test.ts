import * as vscode from 'vscode';
import { CustomQueryType } from '../../../common/gitlab/custom_query_type';
import { createFakePartial } from '../../../common/test_utils/create_fake_partial';
import { mr, customQuery, projectInRepository, mrDiscussionSummary } from '../../test_utils/entities';
import { getGitLabService } from '../../gitlab/get_gitlab_service';
import { GitLabService } from '../../gitlab/gitlab_service';
import { mrApprovalsService } from '../../gitlab/mr_approvals_service';
import { avatarCacheService } from '../../gitlab/avatar_cache';
import { mrDiscussionSummaryService } from '../../gitlab/mr_discussion_summary_service';
import { ItemModel } from './item_model';

import { CustomQueryItemModel } from './custom_query_item_model';

jest.mock('../../gitlab/get_gitlab_service');
jest.mock('../../gitlab/avatar_cache');

describe('CustomQueryItem', () => {
  let item: vscode.TreeItem;

  describe('item labeled as a query', () => {
    beforeEach(() => {
      item = new CustomQueryItemModel(customQuery, projectInRepository).getTreeItem();
    });

    it('should have query name as label', () => {
      expect(item.label).toBe('Query name');
    });

    it('should have filter icon', () => {
      expect(item.iconPath).toEqual(new vscode.ThemeIcon('filter'));
    });
  });

  describe('MR query children', () => {
    beforeEach(() => {
      mrApprovalsService.clear();
      mrDiscussionSummaryService.clear();
      jest.mocked(avatarCacheService.getAvatarUri).mockResolvedValue(undefined);
      jest.mocked(getGitLabService).mockReturnValue(
        createFakePartial<GitLabService>({
          getIssuables: jest.fn().mockResolvedValue([mr]),
        }),
      );
    });

    it('adds approval description to MR items', async () => {
      const mrQuery = { ...customQuery, type: CustomQueryType.MR };
      jest.spyOn(mrApprovalsService, 'getApprovalSummaries').mockResolvedValue(
        new Map([[mr.id, { count: 2, approvedByCurrentUser: true }]]),
      );
      jest.spyOn(mrDiscussionSummaryService, 'getDiscussionSummaries').mockResolvedValue(new Map());

      const [mrItemModel] = await new CustomQueryItemModel(mrQuery, projectInRepository).getChildren();
      const mrTreeItem = (mrItemModel as ItemModel).getTreeItem();

      expect(mrTreeItem.label).toBe('✓2 · Issuable Title');
      expect(mrTreeItem.description).toBeUndefined();
      expect(mrTreeItem.tooltip).toBe('!2000 · 2 approvals · You approved');
    });

    it('adds discussion progress to MR item tooltip', async () => {
      const mrQuery = { ...customQuery, type: CustomQueryType.MR };
      jest.spyOn(mrApprovalsService, 'getApprovalSummaries').mockResolvedValue(new Map());
      jest
        .spyOn(mrDiscussionSummaryService, 'getDiscussionSummaries')
        .mockResolvedValue(new Map([[mr.id, mrDiscussionSummary]]));

      const [mrItemModel] = await new CustomQueryItemModel(mrQuery, projectInRepository).getChildren();
      const mrTreeItem = (mrItemModel as ItemModel).getTreeItem();

      expect(mrTreeItem.tooltip).toBe('!2000 · 1 / 3 discussed');
    });

    it('resolves cached avatar uris for MR query items', async () => {
      const mrQuery = { ...customQuery, type: CustomQueryType.MR };
      const avatarUri = vscode.Uri.file('/tmp/avatar.png');
      jest.mocked(avatarCacheService.getAvatarUri).mockResolvedValue(avatarUri);

      const [mrItemModel] = await new CustomQueryItemModel(mrQuery, projectInRepository).getChildren();

      expect(avatarCacheService.getAvatarUri).toHaveBeenCalledWith(mr.author.avatar_url);
      expect((mrItemModel as ItemModel).getTreeItem().iconPath).toEqual(avatarUri);
    });
  });
});
