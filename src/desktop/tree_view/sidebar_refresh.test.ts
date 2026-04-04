import { currentBranchRefresher } from '../current_branch_refresher';
import {
  refreshCurrentBranchTree,
  refreshMrDiscussionViews,
  refreshSidebarTrees,
  setCurrentBranchDataProvider,
  setIssuableDataProvider,
  setMrDiscussionsDataProvider,
} from './sidebar_refresh';

jest.mock('../current_branch_refresher', () => ({
  currentBranchRefresher: {
    refresh: jest.fn().mockResolvedValue(undefined),
  },
}));

describe('sidebar_refresh', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('refreshes the issuable and MR discussions trees before refreshing branch state', async () => {
    const issuableProvider = {
      refresh: jest.fn(),
      getChildren: jest.fn(),
      getTreeItem: jest.fn(),
    };
    const mrDiscussionsProvider = {
      refresh: jest.fn(),
      getChildren: jest.fn(),
      getTreeItem: jest.fn(),
    };

    setIssuableDataProvider(issuableProvider);
    setMrDiscussionsDataProvider(mrDiscussionsProvider);

    await refreshSidebarTrees();

    expect(issuableProvider.refresh).toHaveBeenCalled();
    expect(mrDiscussionsProvider.refresh).toHaveBeenCalled();
    expect(currentBranchRefresher.refresh).toHaveBeenCalledWith(true);
  });

  it('refreshes only MR discussions when asked', () => {
    const mrDiscussionsProvider = {
      refresh: jest.fn(),
      getChildren: jest.fn(),
      getTreeItem: jest.fn(),
    };

    setMrDiscussionsDataProvider(mrDiscussionsProvider);

    refreshMrDiscussionViews();

    expect(mrDiscussionsProvider.refresh).toHaveBeenCalled();
    expect(currentBranchRefresher.refresh).not.toHaveBeenCalled();
  });

  it('refreshes only current branch tree when asked', () => {
    const currentBranchProvider = {
      refresh: jest.fn(),
      getChildren: jest.fn(),
      getTreeItem: jest.fn(),
    };

    setCurrentBranchDataProvider(currentBranchProvider);

    refreshCurrentBranchTree();

    expect(currentBranchProvider.refresh).toHaveBeenCalled();
    expect(currentBranchRefresher.refresh).not.toHaveBeenCalled();
  });
});
