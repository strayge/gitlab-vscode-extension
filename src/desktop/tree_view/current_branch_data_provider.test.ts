import * as vscode from 'vscode';
import { Disposable, TreeItemCheckboxState } from 'vscode';
import { BranchState, TagState } from '../current_branch_refresher';
import {
  mrVersion,
  mr,
  pipeline,
  job,
  issue,
  projectInRepository,
  securityReportComparer,
} from '../test_utils/entities';
import {
  getLocalFeatureFlagService,
  LocalFeatureFlagService,
} from '../../common/feature_flags/local_feature_flag_service';
import { createFakePartial } from '../../common/test_utils/create_fake_partial';
import { DISCUSSION_STATE_NONE } from '../constants';
import { ReviewedFilesService } from '../review/reviewed_files';
import { avatarCacheService } from '../gitlab/avatar_cache';
import { mrApprovalsService } from '../gitlab/mr_approvals_service';
import { mrDiscussionSummaryService } from '../gitlab/mr_discussion_summary_service';
import { InMemoryMemento } from '../../../test/integration/test_infrastructure/in_memory_memento';
import { CurrentBranchDataProvider } from './current_branch_data_provider';
import { ChangedFileItem } from './items/changed_file_item';
import { ChangedFolderItem } from './items/changed_folder_item';
import { ItemModel } from './items/item_model';
import { PipelineItemModel } from './items/pipeline_item_model';

jest.mock('./items/mr_item_model');
jest.mock('./items/pipeline_item_model');
jest.mock('../../common/utils/extension_configuration');
jest.mock('../../common/feature_flags/local_feature_flag_service');
jest.mock('../gitlab/mr_approvals_service');
jest.mock('../gitlab/mr_discussion_summary_service');
jest.mock('../gitlab/avatar_cache');

const isItemModel = (object: unknown): object is ItemModel => {
  if (object !== null && typeof object === 'object' && 'dispose' in object) {
    return typeof (object as ItemModel).dispose === 'function';
  }
  return false;
};

const branchState: BranchState = {
  type: 'branch',
  mr,
  pipeline,
  jobs: [job],
  issues: [issue],
  projectInRepository,
  userInitiated: true,
};

const tagState: TagState = {
  type: 'tag',
  pipeline,
  jobs: [job],
  projectInRepository,
  userInitiated: true,
};

describe('CurrentBranchDataProvider', () => {
  let currentBranchProvider: CurrentBranchDataProvider;
  let pipelineItem: Disposable;
  let mrItem: Disposable;
  let reviewedFilesService: ReviewedFilesService;

  describe('instance', () => {
    beforeEach(async () => {
      jest.mocked(mrApprovalsService.getApprovalSummary).mockResolvedValue(undefined);
      jest.mocked(mrDiscussionSummaryService.getDiscussionSummary).mockResolvedValue(undefined);
      jest.mocked(avatarCacheService.getAvatarUri).mockResolvedValue(undefined);
      jest
        .mocked(getLocalFeatureFlagService)
        .mockReturnValue(createFakePartial<LocalFeatureFlagService>({ isEnabled: () => false }));
      reviewedFilesService = new ReviewedFilesService(new InMemoryMemento());
      currentBranchProvider = new CurrentBranchDataProvider(reviewedFilesService);
      await currentBranchProvider.refresh(branchState);
      [pipelineItem, mrItem] = (await currentBranchProvider.getChildren(undefined)).filter(
        isItemModel,
      );
    });

    describe('disposing items', () => {
      it('dispose is not called before refresh', () => {
        expect(pipelineItem.dispose).not.toHaveBeenCalled();
        expect(mrItem.dispose).not.toHaveBeenCalled();
      });

      it('disposes previous items when we render valid state', async () => {
        await currentBranchProvider.getChildren(undefined);
        expect(pipelineItem.dispose).toHaveBeenCalled();
        expect(mrItem.dispose).toHaveBeenCalled();
      });

      it('disposes previous branch items when we render tag state', async () => {
        currentBranchProvider.refresh(tagState);
        await currentBranchProvider.getChildren(undefined);
        expect(pipelineItem.dispose).toHaveBeenCalled();
        expect(mrItem.dispose).toHaveBeenCalled();
      });

      it('disposes previous items when we render invalid state', async () => {
        currentBranchProvider.refresh({ type: 'invalid' });
        await currentBranchProvider.getChildren(undefined);
        expect(pipelineItem.dispose).toHaveBeenCalled();
        expect(mrItem.dispose).toHaveBeenCalled();
      });

      it('does not dispose mr item if the refresh is not user initiated', async () => {
        currentBranchProvider.refresh({ ...branchState, userInitiated: false });
        await currentBranchProvider.getChildren(undefined);
        expect(mrItem.dispose).not.toHaveBeenCalled();
      });

      it('reuses the same mr item if the refresh was not user initiated', async () => {
        currentBranchProvider.refresh({ ...branchState, userInitiated: false });
        const [, newMrItem] = await currentBranchProvider.getChildren(undefined);
        expect(newMrItem).toBe(mrItem);
      });

      it('recreates the mr item for lightweight same-state refreshes', async () => {
        currentBranchProvider.refresh();
        const [, newMrItem] = await currentBranchProvider.getChildren(undefined);
        expect(newMrItem).not.toBe(mrItem);
      });
    });

    describe('MR Item', () => {
      it('reuses the same mr item if the refresh was not user initiated', async () => {
        currentBranchProvider.refresh({ ...branchState, userInitiated: false });
        const [, newMrItem] = await currentBranchProvider.getChildren(undefined);
        expect(newMrItem).toBe(mrItem);
      });

      it('renders new MR item if the user initiated the refresh', async () => {
        currentBranchProvider.refresh({ ...branchState, userInitiated: true });
        const [, newMrItem] = await currentBranchProvider.getChildren(undefined);
        expect(newMrItem).not.toBe(mrItem);
      });

      it('resolves cached avatar uri before creating the MR item', async () => {
        const avatarUri = { scheme: 'file', fsPath: '/tmp/avatar.png' } as vscode.Uri;
        jest.mocked(avatarCacheService.getAvatarUri).mockResolvedValue(avatarUri);

        await currentBranchProvider.createMrItem(branchState);

        expect(avatarCacheService.getAvatarUri).toHaveBeenCalledWith(branchState.mr!.author.avatar_url);
      });

      it('loads discussion summary before creating the MR item', async () => {
        await currentBranchProvider.createMrItem(branchState);

        expect(mrDiscussionSummaryService.getDiscussionSummary).toHaveBeenCalledWith(
          branchState.projectInRepository,
          branchState.mr,
        );
      });

      it('invalidates discussion summary when branch state refreshes with an MR', () => {
        currentBranchProvider.refresh(branchState);

        expect(mrDiscussionSummaryService.invalidateMr).toHaveBeenCalledWith(
          branchState.projectInRepository,
          branchState.mr,
        );
      });

      it('if the MR is different, even automatic (not user initiated) refresh triggers rerender', async () => {
        currentBranchProvider.refresh({
          ...branchState,
          mr: { ...mr, id: 99999 },
          userInitiated: false,
        });
        const [, newMrItem] = await currentBranchProvider.getChildren(undefined);
        expect(newMrItem).not.toBe(mrItem);
      });

      it('persists checkbox changes only for changed file items', async () => {
        const changedItem = new ChangedFileItem(
          mr,
          mrVersion,
          {
            old_path: 'src/test.js',
            new_path: 'src/test.js',
            a_mode: '100644',
            b_mode: '100644',
            new_file: false,
            deleted_file: false,
            renamed_file: false,
            diff: '@@ -1 +1 @@\n-old\n+new\n',
          },
          '/repo',
          () => DISCUSSION_STATE_NONE,
        );

        await currentBranchProvider.onDidChangeCheckboxState({
          items: [
            [changedItem, 1],
            [{ label: 'not a changed file' } as never, 1],
          ],
        } as never);

        expect(
          reviewedFilesService.getReviewedState(branchState.projectInRepository, mr, changedItem.file)
            ?.reviewed,
        ).toBe(true);
      });

      it('checking a directory marks all descendant files reviewed', async () => {
        const folderFiles = [
          new ChangedFileItem(
            mr,
            mrVersion,
            {
              old_path: 'folder/a.js',
              new_path: 'folder/a.js',
              a_mode: '100644',
              b_mode: '100644',
              new_file: false,
              deleted_file: false,
              renamed_file: false,
              diff: '@@ -1 +1 @@\n-old\n+new\n',
            },
            '/repo',
            () => DISCUSSION_STATE_NONE,
          ),
          new ChangedFileItem(
            mr,
            mrVersion,
            {
              old_path: 'folder/sub/b.js',
              new_path: 'folder/sub/b.js',
              a_mode: '100644',
              b_mode: '100644',
              new_file: false,
              deleted_file: false,
              renamed_file: false,
              diff: '@@ -1 +1 @@\n-old\n+new\n',
            },
            '/repo',
            () => DISCUSSION_STATE_NONE,
          ),
        ];
        const folder = new ChangedFolderItem(
          'folder',
          [
            { path: 'a.js', item: folderFiles[0] },
            { path: 'sub/b.js', item: folderFiles[1] },
          ],
          'folder',
        );

        await currentBranchProvider.onDidChangeCheckboxState({
          items: [[folder, TreeItemCheckboxState.Checked]],
        } as never);

        expect(
          reviewedFilesService.getReviewedState(branchState.projectInRepository, mr, folderFiles[0].file)
            ?.reviewed,
        ).toBe(true);
        expect(
          reviewedFilesService.getReviewedState(branchState.projectInRepository, mr, folderFiles[1].file)
            ?.reviewed,
        ).toBe(true);
        expect(folderFiles[0].resourceUri?.query).toMatch('reviewed=true');
        expect(folderFiles[1].resourceUri?.query).toMatch('reviewed=true');
      });

      it('unchecking a directory marks all descendant files unreviewed', async () => {
        const folderFiles = [
          new ChangedFileItem(
            mr,
            mrVersion,
            {
              old_path: 'folder/a.js',
              new_path: 'folder/a.js',
              a_mode: '100644',
              b_mode: '100644',
              new_file: false,
              deleted_file: false,
              renamed_file: false,
              diff: '@@ -1 +1 @@\n-old\n+new\n',
            },
            '/repo',
            () => DISCUSSION_STATE_NONE,
            true,
            true,
          ),
          new ChangedFileItem(
            mr,
            mrVersion,
            {
              old_path: 'folder/sub/b.js',
              new_path: 'folder/sub/b.js',
              a_mode: '100644',
              b_mode: '100644',
              new_file: false,
              deleted_file: false,
              renamed_file: false,
              diff: '@@ -1 +1 @@\n-old\n+new\n',
            },
            '/repo',
            () => DISCUSSION_STATE_NONE,
            true,
            true,
          ),
        ];
        await reviewedFilesService.setReviewed(
          branchState.projectInRepository,
          mr,
          folderFiles[0].file,
          true,
        );
        await reviewedFilesService.setReviewed(
          branchState.projectInRepository,
          mr,
          folderFiles[1].file,
          true,
        );
        const folder = new ChangedFolderItem(
          'folder',
          [
            { path: 'a.js', item: folderFiles[0] },
            { path: 'sub/b.js', item: folderFiles[1] },
          ],
          'folder',
        );

        await currentBranchProvider.onDidChangeCheckboxState({
          items: [[folder, TreeItemCheckboxState.Unchecked]],
        } as never);

        expect(
          reviewedFilesService.getReviewedState(branchState.projectInRepository, mr, folderFiles[0].file)
            ?.reviewed,
        ).toBe(false);
        expect(
          reviewedFilesService.getReviewedState(branchState.projectInRepository, mr, folderFiles[1].file)
            ?.reviewed,
        ).toBe(false);
        expect(folderFiles[0].resourceUri?.query).toMatch('reviewed=false');
        expect(folderFiles[1].resourceUri?.query).toMatch('reviewed=false');
      });

      it('updates ancestor directory checkbox state immediately when a file changes', async () => {
        const nestedFile = new ChangedFileItem(
          mr,
          mrVersion,
          {
            old_path: 'folder/sub/b.js',
            new_path: 'folder/sub/b.js',
            a_mode: '100644',
            b_mode: '100644',
            new_file: false,
            deleted_file: false,
            renamed_file: false,
            diff: '@@ -1 +1 @@\n-old\n+new\n',
          },
          '/repo',
          () => DISCUSSION_STATE_NONE,
        );
        const topFolder = new ChangedFolderItem(
          'folder',
          [{ path: 'sub/b.js', item: nestedFile }],
          'folder',
        );

        await currentBranchProvider.onDidChangeCheckboxState({
          items: [[nestedFile, TreeItemCheckboxState.Checked]],
        } as never);

        expect(topFolder.checkboxState).toBe(TreeItemCheckboxState.Checked);
      });

      it('updates all ancestor directories immediately when a deep file changes', async () => {
        const nestedFile = new ChangedFileItem(
          mr,
          mrVersion,
          {
            old_path: 'folder/sub/deep/b.js',
            new_path: 'folder/sub/deep/b.js',
            a_mode: '100644',
            b_mode: '100644',
            new_file: false,
            deleted_file: false,
            renamed_file: false,
            diff: '@@ -1 +1 @@\n-old\n+new\n',
          },
          '/repo',
          () => DISCUSSION_STATE_NONE,
        );
        const rootFolder = new ChangedFolderItem(
          '',
          [{ path: 'folder/sub/deep/b.js', item: nestedFile }],
          '',
        );
        const [folder] = rootFolder.getChildren() as ChangedFolderItem[];
        const [file] = folder.getChildren();

        await currentBranchProvider.onDidChangeCheckboxState({
          items: [[file, TreeItemCheckboxState.Checked]],
        } as never);

        expect(folder.checkboxState).toBe(TreeItemCheckboxState.Checked);
        expect(rootFolder.checkboxState).toBe(TreeItemCheckboxState.Checked);
      });
    });

    describe('Security findings item', () => {
      describe('security scans flag off', () => {
        beforeEach(() => {
          jest
            .mocked(getLocalFeatureFlagService)
            .mockReturnValue(
              createFakePartial<LocalFeatureFlagService>({ isEnabled: () => false }),
            );
        });

        it('does not render item', async () => {
          currentBranchProvider.refresh({
            ...branchState,
            pipeline: { ...pipeline, status: 'running' },
          });

          const [, , , securityItem] = await currentBranchProvider.getChildren(undefined);
          expect(securityItem as ItemModel).toBe(undefined);
        });
      });
      describe('security scans flag on', () => {
        beforeEach(() => {
          jest
            .mocked(getLocalFeatureFlagService)
            .mockReturnValue(createFakePartial<LocalFeatureFlagService>({ isEnabled: () => true }));
        });

        it('renders no scans found', async () => {
          currentBranchProvider.refresh({
            ...branchState,
            pipeline: { ...pipeline, status: 'success' },
            mr: undefined,
            securityFindings: undefined,
          });

          const [, , , securityItem] = await currentBranchProvider.getChildren(undefined);
          expect((securityItem as ItemModel).getTreeItem().label).toBe('No security scans found');
        });

        it('renders scanning state', async () => {
          currentBranchProvider.refresh({
            ...branchState,
            pipeline: { ...pipeline, status: 'running' },
            securityFindings: undefined,
          });

          const [, , , securityItem] = await currentBranchProvider.getChildren(undefined);
          expect((securityItem as ItemModel).getTreeItem().label).toBe('Security scanning');
        });

        it('renders complete state', async () => {
          currentBranchProvider.refresh({
            ...branchState,
            pipeline: { ...pipeline, status: 'success' },
            securityFindings: securityReportComparer,
          });

          const [, , , securityItem] = await currentBranchProvider.getChildren(undefined);
          expect((securityItem as ItemModel).getTreeItem().label).toBe('Security scanning');
        });
      });
    });

    describe('Pipeline item', () => {
      it.each([tagState, branchState])('renders pipeline item for $type state', async state => {
        currentBranchProvider.refresh(state);
        const [pipelineItemModel] = await currentBranchProvider.getChildren(undefined);
        expect(pipelineItemModel).toBeInstanceOf(PipelineItemModel);
      });
    });
  });

  describe('static functions', () => {
    describe('getSecurityReportType', () => {
      it.each`
        pipelineStatus            | securityReportStatus | scanResultsType
        ${'failed'}               | ${'ERROR'}           | ${'PIPELINE_FAILED'}
        ${'canceled'}             | ${'ERROR'}           | ${'PIPELINE_CANCELED'}
        ${'preparing'}            | ${'ERROR'}           | ${'PIPELINE_PREPARING'}
        ${'waiting_for_callback'} | ${'ERROR'}           | ${'PIPELINE_WAITING_FOR_CALLBACK'}
        ${'waiting_for_resource'} | ${'ERROR'}           | ${'PIPELINE_WAITING_FOR_RESOURCE'}
        ${'running'}              | ${'ERROR'}           | ${'PIPELINE_RUNNING'}
        ${'skipped'}              | ${'ERROR'}           | ${'PIPELINE_SKIPPED'}
        ${'success'}              | ${'PARSING'}         | ${'PARSING'}
        ${'success'}              | ${'PARSED'}          | ${'COMPLETE'}
        ${'success'}              | ${'ERROR'}           | ${'PARSE_ERROR'}
      `(
        'returns "$scanResultsType" when pipeline status is "$pipelineStatus" and securty report status is "$securityReportStatus"',
        ({ pipelineStatus, securityReportStatus, scanResultsType }) => {
          const localBranchState: BranchState = {
            ...branchState,
            pipeline: {
              ...pipeline,
              status: pipelineStatus,
            },
            securityFindings: {
              ...securityReportComparer,
              status: securityReportStatus,
            },
          };

          expect(CurrentBranchDataProvider.getSecurityReportType(localBranchState)).toBe(
            scanResultsType,
          );
        },
      );

      it('returns "NO_SCANS_FOUND" when there is no associated merge request', () => {
        const localBranchState: BranchState = {
          ...branchState,
          mr: undefined,
          pipeline: undefined,
          securityFindings: undefined,
        };

        expect(CurrentBranchDataProvider.getSecurityReportType(localBranchState)).toBe(
          'NO_SCANS_FOUND',
        );
      });
    });
  });
});
