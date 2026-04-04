import * as vscode from 'vscode';
import {
  FeatureFlag,
  getLocalFeatureFlagService,
} from '../../common/feature_flags/local_feature_flag_service';
import {
  TreeState,
  BranchState,
  InvalidState,
  TagState,
  currentBranchRefresher,
} from '../current_branch_refresher';
import { DetachedHeadError } from '../errors/detached_head_error';
import { avatarCacheService } from '../gitlab/avatar_cache';
import { mrApprovalsService } from '../gitlab/mr_approvals_service';
import { mrDiscussionSummaryService } from '../gitlab/mr_discussion_summary_service';
import { ReviewedFilesService } from '../review/reviewed_files';
import { ChangedFileItem } from './items/changed_file_item';
import { ChangedFolderItem } from './items/changed_folder_item';
import { ErrorItem } from './items/error_item';
import { ItemModel } from './items/item_model';
import { MrItemModel } from './items/mr_item_model';
import { IssueItem } from './items/issue_item';
import { PipelineRootItemModel } from './items/pipeline_root_item_model';
import { SecurityResultsItemModel } from './items/security/security_results_item_model';
import { SecurityResultsType } from './items/security/constants';
import { onSidebarViewStateChange } from './sidebar_view_state';

export class CurrentBranchDataProvider
  implements vscode.TreeDataProvider<ItemModel | vscode.TreeItem>
{
  #eventEmitter = new vscode.EventEmitter<ItemModel | vscode.TreeItem | undefined>();

  onDidChangeTreeData = this.#eventEmitter.event;

  #state: TreeState = { type: 'invalid' };

  #pipelineItem?: PipelineRootItemModel;

  #mrState?: { mr: RestMr; item: MrItemModel };

  #busyPipelineIds: Set<number> = new Set();

  #busyJobIds: Set<number> = new Set();

  #reviewedFilesService?: ReviewedFilesService;

  #forceRecreateMrItem = false;

  constructor(reviewedFilesService?: ReviewedFilesService) {
    this.#reviewedFilesService = reviewedFilesService;
    onSidebarViewStateChange(() => this.refresh(this.#state), this);
    currentBranchRefresher.onStateChanged(e => this.refresh(e));
  }

  setReviewedFilesService(reviewedFilesService: ReviewedFilesService) {
    this.#reviewedFilesService = reviewedFilesService;
  }

  createPipelineItem(state: BranchState | TagState) {
    if (!state.pipeline) {
      return new vscode.TreeItem('No pipeline found');
    }
    this.#pipelineItem = new PipelineRootItemModel(
      state.projectInRepository,
      state.pipeline,
      state.jobs,
      state.type === 'tag' ? 'Tag Pipeline' : 'Pipeline',
      this.#busyPipelineIds.has(state.pipeline.id),
      this.#busyJobIds,
    );
    return this.#pipelineItem;
  }

  disposeMrItem() {
    this.#mrState?.item.dispose();
    this.#mrState = undefined;
  }

  static getSecurityReportType(state: BranchState): SecurityResultsType {
    if (state.pipeline?.status === 'failed') {
      return 'PIPELINE_FAILED';
    }
    if (state.pipeline?.status === 'canceled') {
      return 'PIPELINE_CANCELED';
    }
    if (state.pipeline?.status === 'preparing') {
      return 'PIPELINE_PREPARING';
    }
    if (state.pipeline?.status === 'waiting_for_callback') {
      return 'PIPELINE_WAITING_FOR_CALLBACK';
    }
    if (state.pipeline?.status === 'waiting_for_resource') {
      return 'PIPELINE_WAITING_FOR_RESOURCE';
    }
    if (state.pipeline?.status === 'running') {
      return 'PIPELINE_RUNNING';
    }
    if (state.pipeline?.status === 'skipped') {
      return 'PIPELINE_SKIPPED';
    }
    if (state.securityFindings?.status === 'PARSING') {
      return 'PARSING';
    }
    if (state.securityFindings?.status === 'PARSED') {
      return 'COMPLETE';
    }
    if (!state.mr || !state.securityFindings?.report) {
      return 'NO_SCANS_FOUND';
    }
    if (state.securityFindings?.status === 'ERROR') {
      return 'PARSE_ERROR';
    }

    return 'ERROR';
  }

  static createSecurityFindingsItem(state: BranchState): ItemModel {
    return new SecurityResultsItemModel(
      state.projectInRepository,
      this.getSecurityReportType(state),
      state.securityFindings,
    );
  }

  async createMrItem(state: BranchState): Promise<vscode.TreeItem | ItemModel> {
    if (!this.#forceRecreateMrItem && !state.userInitiated && this.#mrState && this.#mrState.mr.id === state.mr?.id)
      return this.#mrState.item;
    this.disposeMrItem();
    this.#forceRecreateMrItem = false;
    if (!state.mr) return new vscode.TreeItem('No merge request found');
    const [approvalSummary, discussionSummary] = await Promise.all([
      mrApprovalsService.getApprovalSummary(state.projectInRepository, state.mr),
      mrDiscussionSummaryService.getDiscussionSummary(state.projectInRepository, state.mr),
    ]);
    const avatarUri = state.mr.author.avatar_url
      ? await avatarCacheService.getAvatarUri(state.mr.author.avatar_url)
      : undefined;
    const item = new MrItemModel(
      state.mr,
      state.projectInRepository,
      this.#reviewedFilesService,
      approvalSummary,
      discussionSummary,
      avatarUri,
    );
    this.#mrState = { mr: state.mr, item };
    return item;
  }

  static createClosingIssueItems(rootFsPath: string, issues: RestIssuable[]) {
    if (issues.length === 0) return [new vscode.TreeItem('No closing issue found')];
    return issues.map(issue => new IssueItem(issue, rootFsPath));
  }

  static renderInvalidState(state: InvalidState): vscode.TreeItem[] {
    if (state.isSwitchingBranch) {
      const item = new vscode.TreeItem('Switching branches...');
      item.iconPath = new vscode.ThemeIcon('loading~spin');
      return [item];
    }
    if (state.error) {
      if (state.error instanceof DetachedHeadError) {
        return [new ErrorItem(state.error.message)];
      }
      return [new ErrorItem()];
    }
    return [];
  }

  async getChildren(item: ItemModel | undefined): Promise<(ItemModel | vscode.TreeItem)[]> {
    if (item) return item.getChildren();
    this.#pipelineItem?.dispose();
    this.#pipelineItem = undefined;
    if (this.#state.type === 'invalid') {
      this.disposeMrItem();
      return CurrentBranchDataProvider.renderInvalidState(this.#state);
    }
    if (this.#state.type === 'branch') {
      const mrItem = await this.createMrItem(this.#state);
      const pipelineItem = this.createPipelineItem(this.#state);
      const closingIssuesItems = CurrentBranchDataProvider.createClosingIssueItems(
        this.#state.projectInRepository.pointer.repository.rootFsPath,
        this.#state.issues,
      );

      if (getLocalFeatureFlagService().isEnabled(FeatureFlag.SecurityScans)) {
        const securityFindingsItem = CurrentBranchDataProvider.createSecurityFindingsItem(
          this.#state,
        );
        return [pipelineItem, mrItem, ...closingIssuesItems, securityFindingsItem];
      }

      return [pipelineItem, mrItem, ...closingIssuesItems];
    }
    if (this.#state.type === 'tag') {
      this.disposeMrItem();
      const pipelineItem = this.createPipelineItem(this.#state);
      return [pipelineItem];
    }
    throw new Error('Unknown head ref state type');
  }

  getTreeItem(item: ItemModel | vscode.TreeItem) {
    if (item instanceof ItemModel) return item.getTreeItem();
    return item;
  }

  refresh(state: TreeState = this.#state) {
    if (state.type === 'branch' && state.mr) {
      mrApprovalsService.invalidateMr(state.projectInRepository, state.mr);
      mrDiscussionSummaryService.invalidateMr(state.projectInRepository, state.mr);
      if (this.#state.type === 'branch' && this.#state.mr?.id === state.mr.id && state === this.#state) {
        this.#forceRecreateMrItem = true;
      }
    }
    this.#state = state;
    this.#eventEmitter.fire(undefined);
  }

  async onDidChangeCheckboxState(
    e: vscode.TreeCheckboxChangeEvent<ItemModel | vscode.TreeItem>,
  ): Promise<void> {
    if (!this.#reviewedFilesService || this.#state.type !== 'branch') return;
    const { projectInRepository } = this.#state;
    const reviewedFilesService = this.#reviewedFilesService;
    const updates = new Map<ChangedFileItem, vscode.TreeItemCheckboxState>();
    const itemsToRefresh = new Set<vscode.TreeItem>();
    const allAncestorFolders = new Set<ChangedFolderItem>();

    const refreshAncestors = (fileItem: ChangedFileItem) => {
      fileItem.getParentFolders().forEach(parent => {
        allAncestorFolders.add(parent);
      });
    };

    e.items.forEach(([item, checkboxState]) => {
      if (item instanceof ChangedFileItem) {
        item.setReviewed(checkboxState === vscode.TreeItemCheckboxState.Checked);
        updates.set(item, checkboxState);
        itemsToRefresh.add(item);
        refreshAncestors(item);
        return;
      }

      if (item instanceof ChangedFolderItem) {
        item.getDescendantFileItems().forEach(fileItem => {
          fileItem.setReviewed(checkboxState === vscode.TreeItemCheckboxState.Checked);
          updates.set(fileItem, checkboxState);
          itemsToRefresh.add(fileItem);
          refreshAncestors(fileItem);
        });
        allAncestorFolders.add(item);
      }
    });

    [...allAncestorFolders]
      .sort((left, right) => left.getParentFolders().length - right.getParentFolders().length)
      .reverse()
      .forEach(folder => {
        folder.refreshCheckboxState();
        itemsToRefresh.add(folder);
      });

    itemsToRefresh.forEach(item => this.#eventEmitter.fire(item));

    await Promise.all(
      [...updates.entries()].map(([item, checkboxState]) =>
        reviewedFilesService.setReviewed(
          projectInRepository,
          item.mr,
          item.file,
          checkboxState === vscode.TreeItemCheckboxState.Checked,
        ),
      ),
    );
  }

  async withMarkedAsBusy<T>(
    type: 'pipeline' | 'job',
    id: number,
    task: () => Promise<T>,
  ): Promise<T> {
    if (type === 'pipeline') {
      this.#busyPipelineIds.add(id);
    } else {
      this.#busyJobIds.add(id);
    }
    this.#eventEmitter.fire(undefined);

    try {
      return await task();
    } finally {
      if (type === 'pipeline') {
        this.#busyPipelineIds.delete(id);
      } else {
        this.#busyJobIds.delete(id);
      }
      this.#eventEmitter.fire(undefined);
    }
  }
}

export const currentBranchDataProvider = new CurrentBranchDataProvider();
