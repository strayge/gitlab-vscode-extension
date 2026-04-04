import * as vscode from 'vscode';
import { BranchState, TreeState, currentBranchRefresher } from '../current_branch_refresher';
import { DetachedHeadError } from '../errors/detached_head_error';
import { avatarCacheService } from '../gitlab/avatar_cache';
import { GqlTextDiffDiscussion } from '../gitlab/graphql/get_discussions';
import { getGitLabService } from '../gitlab/get_gitlab_service';
import { mrCache } from '../gitlab/mr_cache';
import { handleError } from '../../common/errors/handle_error';
import { UserFriendlyError } from '../../common/errors/user_friendly_error';
import { ErrorItem } from './items/error_item';
import { ItemModel } from './items/item_model';
import {
  MrDiscussionFileGroupItem,
  mrDiscussionFileGroupItemId,
} from './items/mr_discussion_file_group_item';
import { MrDiscussionRowItem } from './items/mr_discussion_row_item';
import { RefreshableTreeDataProvider } from './sidebar_refresh';
import {
  firstNoteFrom,
  groupDiscussionsByCanonicalPath,
  isTextDiffDiscussion,
  summarizeDiscussion,
  reviewUrisForMrDiscussionPath,
} from './mr_discussions_tree';
import { MrDiscussionsViewOptions } from './mr_discussions_view_options';

type DiscussionsTreeState = TreeState | { type: 'loading' };

const mrIdentityFromState = (state: DiscussionsTreeState): number | undefined =>
  state.type === 'branch' && state.mr ? state.mr.id : undefined;

const initialFileGroupCollapsibleState = (
  discussions: GqlTextDiffDiscussion[],
): vscode.TreeItemCollapsibleState =>
  discussions.every(discussion => discussion.resolved)
    ? vscode.TreeItemCollapsibleState.Collapsed
    : vscode.TreeItemCollapsibleState.Expanded;

export class MrDiscussionsDataProvider
  implements RefreshableTreeDataProvider, vscode.Disposable
{
  #eventEmitter = new vscode.EventEmitter<ItemModel | vscode.TreeItem | undefined>();

  readonly onDidChangeTreeData = this.#eventEmitter.event;

  #state: DiscussionsTreeState = { type: 'loading' };

  #activeMrId?: number;

  #fileGroupExpansionState = new Map<string, vscode.TreeItemCollapsibleState>();

  #rootChildrenPromise?: Promise<void>;

  #rootChildren?: (ItemModel | vscode.TreeItem)[];

  #rootChildrenLoadGeneration = 0;

  #stateChangedDisposable: vscode.Disposable;

  #viewBadgeUpdate?: (unresolvedCount: number) => void;

  #viewOptions: MrDiscussionsViewOptions = {
    grouping: 'file',
    sort: 'line',
    showResolved: true,
  };

  constructor() {
    this.#stateChangedDisposable = currentBranchRefresher.onStateChanged(state => this.refresh(state));
  }

  setViewBadgeUpdate(callback: (unresolvedCount: number) => void): void {
    this.#viewBadgeUpdate = callback;
  }

  setViewOptions(viewOptions: MrDiscussionsViewOptions): void {
    this.#viewOptions = viewOptions;
    this.#clearCachedChildren();
    this.#eventEmitter.fire(undefined);
  }

  static createLoadingItem(label = 'Loading merge request discussions...'): vscode.TreeItem {
    const item = new vscode.TreeItem(label);
    item.iconPath = new vscode.ThemeIcon('loading~spin');
    return item;
  }

  static async resolveDiscussionAvatarUris(
    discussions: ReturnType<typeof groupDiscussionsByCanonicalPath>[number]['discussions'],
  ): Promise<Map<string, vscode.Uri>> {
    const avatarUrls = [...new Set(discussions.map(discussion => firstNoteFrom(discussion).author.avatarUrl))]
      .filter((avatarUrl): avatarUrl is string => Boolean(avatarUrl));
    const avatarEntries = await Promise.all(
      avatarUrls.map(async avatarUrl => [avatarUrl, await avatarCacheService.getAvatarUri(avatarUrl)] as const),
    );

    const avatarUris = new Map<string, vscode.Uri>();
    avatarEntries.forEach(([avatarUrl, avatarUri]) => {
      if (avatarUri) {
        avatarUris.set(avatarUrl, avatarUri);
      }
    });

    return avatarUris;
  }

  static renderInvalidState(state: Exclude<DiscussionsTreeState, BranchState | { type: 'loading' }>) {
    if (state.type !== 'invalid') {
      return [MrDiscussionsDataProvider.createLoadingItem()];
    }

    if (state.isSwitchingBranch) {
      return [MrDiscussionsDataProvider.createLoadingItem('Refreshing merge request discussions...')];
    }

    if (state.error) {
      if (state.error instanceof DetachedHeadError) {
        return [new ErrorItem(state.error.message)];
      }

      return [new ErrorItem()];
    }

    return [new vscode.TreeItem('Merge request discussions are unavailable for the current branch.')];
  }

  static createInfoItem(state: BranchState): vscode.TreeItem {
    const { mr } = state;

    if (!mr) {
      return new vscode.TreeItem('No merge request found');
    }

    const item = new vscode.TreeItem(`!${mr.iid} ${mr.title}`, vscode.TreeItemCollapsibleState.None);
    item.id = `mr-discussions-info:${mr.id}`;
    item.description = 'Current merge request';
    item.iconPath = new vscode.ThemeIcon('comment-discussion');
    return item;
  }

  #resetFileGroupExpansionState(): void {
    this.#activeMrId = undefined;
    this.#fileGroupExpansionState.clear();
  }

  #resetCachedChildren(): void {
    this.#rootChildrenPromise = undefined;
  }

  #clearCachedChildren(): void {
    this.#rootChildrenLoadGeneration += 1;
    this.#resetCachedChildren();
    this.#rootChildren = undefined;
  }

  #applyExpansionStateToVisibleChildren(): void {
    this.#rootChildren?.forEach(child => {
      if (!(child instanceof MrDiscussionFileGroupItem)) {
        return;
      }

      const key = this.#getFileGroupKey(child.path);
      const state = key ? this.#fileGroupExpansionState.get(key) : undefined;
      if (state !== undefined) {
        child.setCollapsibleState(state);
      }
    });
  }

  #hasStableRootData(): boolean {
    return this.#state.type === 'branch' && Boolean(this.#state.mr) && Boolean(this.#rootChildren);
  }

  #beginRootChildrenLoad(): Promise<void> {
    if (this.#rootChildrenPromise) {
      return this.#rootChildrenPromise;
    }

    const loadGeneration = this.#rootChildrenLoadGeneration + 1;
    this.#rootChildrenLoadGeneration = loadGeneration;
    this.#rootChildrenPromise = this.#loadRootChildren()
      .then(children => {
        if (this.#rootChildrenLoadGeneration !== loadGeneration) {
          return;
        }

        this.#rootChildren = children;
      })
      .finally(() => {
        if (this.#rootChildrenLoadGeneration !== loadGeneration) {
          return;
        }

        this.#rootChildrenPromise = undefined;
        this.#eventEmitter.fire(undefined);
      });

    return this.#rootChildrenPromise;
  }

  #syncExpansionStateScope(nextState: DiscussionsTreeState): void {
    const nextMrId = mrIdentityFromState(nextState);

    if (nextMrId === undefined) {
      this.#resetFileGroupExpansionState();
      return;
    }

    if (this.#activeMrId !== nextMrId) {
      this.#fileGroupExpansionState.clear();
      this.#activeMrId = nextMrId;
    }
  }

  #getFileGroupKey(path: string): string | undefined {
    if (this.#activeMrId === undefined) {
      return undefined;
    }

    return mrDiscussionFileGroupItemId(this.#activeMrId, path);
  }

  #getFileGroupCollapsibleState(
    path: string,
    discussions: GqlTextDiffDiscussion[],
  ): vscode.TreeItemCollapsibleState {
    const key = this.#getFileGroupKey(path);
    if (!key) {
      return initialFileGroupCollapsibleState(discussions);
    }

    const existingState = this.#fileGroupExpansionState.get(key);
    if (existingState !== undefined) {
      return existingState;
    }

    const seededState = initialFileGroupCollapsibleState(discussions);
    this.#fileGroupExpansionState.set(key, seededState);
    return seededState;
  }

  setFileGroupExpanded(item: MrDiscussionFileGroupItem, isExpanded: boolean): void {
    const key = this.#getFileGroupKey(item.path);
    if (!key) {
      return;
    }

    const state = isExpanded
      ? vscode.TreeItemCollapsibleState.Expanded
      : vscode.TreeItemCollapsibleState.Collapsed;

    this.#fileGroupExpansionState.set(key, state);
    item.setCollapsibleState(state);
  }

  setAllFileGroupsExpanded(isExpanded: boolean): void {
    const state = isExpanded
      ? vscode.TreeItemCollapsibleState.Expanded
      : vscode.TreeItemCollapsibleState.Collapsed;

    this.#rootChildren?.forEach(child => {
      if (!(child instanceof MrDiscussionFileGroupItem)) {
        return;
      }

      const key = this.#getFileGroupKey(child.path);
      if (key) {
        this.#fileGroupExpansionState.set(key, state);
      }
      child.setCollapsibleState(state);
    });
    this.#eventEmitter.fire(undefined);
  }

  async getVisibleFileGroups(): Promise<MrDiscussionFileGroupItem[]> {
    return (this.#rootChildren ?? []).filter(
      (child): child is MrDiscussionFileGroupItem => child instanceof MrDiscussionFileGroupItem,
    );
  }

  async getRootItem(): Promise<vscode.TreeItem | undefined> {
    if (this.#state.type === 'branch' && this.#state.mr) {
      return MrDiscussionsDataProvider.createInfoItem(this.#state);
    }

    return undefined;
  }

  async getChildren(item?: ItemModel | vscode.TreeItem): Promise<(ItemModel | vscode.TreeItem)[]> {
    if (item instanceof ItemModel) {
      return item.getChildren();
    }

    if (this.#state.type === 'loading') {
      this.#viewBadgeUpdate?.(0);
      return [MrDiscussionsDataProvider.createLoadingItem()];
    }

    if (this.#state.type === 'invalid') {
      this.#viewBadgeUpdate?.(0);
      return MrDiscussionsDataProvider.renderInvalidState(this.#state);
    }

    if (this.#state.type === 'tag') {
      this.#viewBadgeUpdate?.(0);
      return [new vscode.TreeItem('Merge request discussions are unavailable for tags.')];
    }

    if (!this.#state.mr) {
      this.#viewBadgeUpdate?.(0);
      return [new vscode.TreeItem('No merge request found')];
    }

    if (item instanceof vscode.TreeItem) {
      return [];
    }

    if (this.#rootChildren) {
      return [MrDiscussionsDataProvider.createInfoItem(this.#state), ...this.#rootChildren];
    }

    await this.#beginRootChildrenLoad();

    return [MrDiscussionsDataProvider.createInfoItem(this.#state), ...(this.#rootChildren ?? [])];
  }

  async #loadRootChildren(): Promise<(ItemModel | vscode.TreeItem)[]> {
    if (this.#state.type !== 'branch' || !this.#state.mr) {
      return [new vscode.TreeItem('No merge request found')];
    }

    const { mr, projectInRepository } = this.#state;

    try {
      const [{ mrVersion }, discussions] = await Promise.all([
        mrCache.reloadMr(mr, projectInRepository),
        getGitLabService(projectInRepository).getDiscussions({ issuable: mr }),
      ]);
      const textDiffDiscussions = discussions.filter(isTextDiffDiscussion);
      const filteredDiscussions = this.#viewOptions.showResolved
        ? textDiffDiscussions
        : textDiffDiscussions.filter(discussion => !discussion.resolved);
      this.#viewBadgeUpdate?.(textDiffDiscussions.filter(discussion => !discussion.resolved).length);
      if (filteredDiscussions.length === 0) {
        return [
          new vscode.TreeItem(
            textDiffDiscussions.length > 0
              ? 'All text diff discussions are hidden by the current filter'
              : 'No text diff discussions found',
          ),
        ];
      }

      const groupedDiscussions = this.#sortGroupedDiscussions(
        groupDiscussionsByCanonicalPath(
          projectInRepository.pointer.repository.rootFsPath,
          mr,
          mrVersion,
          filteredDiscussions,
        ),
      );
      const avatarUris = await MrDiscussionsDataProvider.resolveDiscussionAvatarUris(filteredDiscussions);

      if (this.#viewOptions.grouping === 'flat') {
        return groupedDiscussions
          .flatMap(({ canonicalPath, discussions: groupedTextDiffDiscussions }) => {
            const { baseFileUri, headFileUri } = reviewUrisForMrDiscussionPath(
              projectInRepository.pointer.repository.rootFsPath,
              mr,
              mrVersion,
              canonicalPath,
            );

            return groupedTextDiffDiscussions.map(
              discussion =>
                new MrDiscussionRowItem(
                  mr,
                  canonicalPath,
                  discussion,
                  baseFileUri,
                  headFileUri,
                  avatarUris.get(firstNoteFrom(discussion).author.avatarUrl ?? ''),
                ),
            );
          })
          .sort((left, right) => this.#compareDiscussionItems(left, right));
      }

      return groupedDiscussions.map(({ canonicalPath, discussions: groupedTextDiffDiscussions }) => {
        const { baseFileUri, headFileUri } = reviewUrisForMrDiscussionPath(
          projectInRepository.pointer.repository.rootFsPath,
          mr,
          mrVersion,
          canonicalPath,
        );
        const iconResourceUri = vscode.Uri.joinPath(
          vscode.Uri.file(projectInRepository.pointer.repository.rootFsPath),
          canonicalPath,
        );

        return new MrDiscussionFileGroupItem(
          mr,
          canonicalPath,
          groupedTextDiffDiscussions.map(
            discussion =>
              new MrDiscussionRowItem(
                mr,
                canonicalPath,
                discussion,
                baseFileUri,
                headFileUri,
                avatarUris.get(firstNoteFrom(discussion).author.avatarUrl ?? ''),
              ),
          ),
          this.#getFileGroupCollapsibleState(canonicalPath, groupedTextDiffDiscussions),
          baseFileUri,
          headFileUri,
          iconResourceUri,
        );
      });
    } catch (e) {
      handleError(new UserFriendlyError('Failed to load merge request discussions', e));
      return [new ErrorItem()];
    }
  }

  getTreeItem(item: ItemModel | vscode.TreeItem): vscode.TreeItem {
    if (item instanceof ItemModel) {
      return item.getTreeItem();
    }

    return item;
  }

  getParent(element: ItemModel | vscode.TreeItem): ItemModel | vscode.TreeItem | undefined {
    return undefined;
  }

  #sortGroupedDiscussions(groupedDiscussions: ReturnType<typeof groupDiscussionsByCanonicalPath>) {
    if (this.#viewOptions.sort === 'updated') {
      return groupedDiscussions
        .map(group => ({
          ...group,
          discussions: [...group.discussions].sort((left, right) =>
            this.#latestActivityFromDiscussion(right).localeCompare(this.#latestActivityFromDiscussion(left)),
          ),
        }))
        .sort((left, right) => {
          const leftLatest = this.#latestActivityFromDiscussion(left.discussions[0]);
          const rightLatest = this.#latestActivityFromDiscussion(right.discussions[0]);
          return rightLatest.localeCompare(leftLatest);
        });
    }

    return groupedDiscussions;
  }

  #latestActivityFromDiscussion(discussion: GqlTextDiffDiscussion): string {
    return discussion.notes.nodes.at(-1)?.createdAt ?? discussion.createdAt;
  }

  #compareDiscussionItems(left: MrDiscussionRowItem, right: MrDiscussionRowItem): number {
    if (this.#viewOptions.sort === 'updated') {
      return this.#latestActivityFromDiscussion(right.discussion).localeCompare(
        this.#latestActivityFromDiscussion(left.discussion),
      );
    }

    const leftLine = left.line ?? Number.MAX_SAFE_INTEGER;
    const rightLine = right.line ?? Number.MAX_SAFE_INTEGER;
    if (leftLine !== rightLine) {
      return leftLine - rightLine;
    }

    return summarizeDiscussion(left.discussion).localeCompare(summarizeDiscussion(right.discussion));
  }

  refresh(state?: TreeState): void {
    const previousMrId = mrIdentityFromState(this.#state);
    const nextState = state ?? this.#state;
    const nextMrId = mrIdentityFromState(nextState);
    const shouldPreserveVisibleChildren =
      previousMrId !== undefined && previousMrId === nextMrId && this.#hasStableRootData();

    if (state) {
      this.#syncExpansionStateScope(state);
      this.#state = state;
      this.#applyExpansionStateToVisibleChildren();
    }

    if (shouldPreserveVisibleChildren || (!state && this.#hasStableRootData())) {
      void this.#beginRootChildrenLoad();
      return;
    }

    this.#clearCachedChildren();
    this.#eventEmitter.fire(undefined);
  }

  dispose(): void {
    this.#stateChangedDisposable.dispose();
    this.#eventEmitter.dispose();
  }
}
