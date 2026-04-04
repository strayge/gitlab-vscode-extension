import * as vscode from 'vscode';
import { MrDiscussionsViewOptionsStore } from './mr_discussions_view_options';

describe('MrDiscussionsViewOptionsStore', () => {
  it('restores and persists view options in workspace state', () => {
    const update = jest.fn();
    const workspaceState = {
      get: jest.fn().mockReturnValue({
        grouping: 'flat',
        sort: 'updated',
        showResolved: false,
      }),
      update,
    } as unknown as vscode.Memento;

    const store = new MrDiscussionsViewOptionsStore(workspaceState);

    expect(store.value).toEqual({
      grouping: 'flat',
      sort: 'updated',
      showResolved: false,
    });

    store.toggleGrouping();

    expect(update).toHaveBeenCalledWith('gitlab.mrDiscussions.viewOptions', {
      grouping: 'file',
      sort: 'updated',
      showResolved: false,
    });
  });
});
