import * as vscode from 'vscode';
import { createExtensionContext } from '../../common/test_utils/entities';
import {
  getSidebarViewState,
  initSidebarViewState,
  setSidebarViewState,
  SidebarViewState,
} from './sidebar_view_state';

jest.mock('vscode');

describe('sidebar_view_state', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('defaults to list view when no saved state exists', async () => {
    const context = createExtensionContext();

    await initSidebarViewState(context);

    expect(getSidebarViewState()).toBe(SidebarViewState.ListView);
    expect(vscode.commands.executeCommand).toHaveBeenCalledWith(
      'setContext',
      'gitlab.sidebarView',
      SidebarViewState.ListView,
    );
  });

  it('restores tree view from global state', async () => {
    const context = createExtensionContext();
    await context.globalState.update('gitlab.sidebarViewState', SidebarViewState.TreeView);

    await initSidebarViewState(context);

    expect(getSidebarViewState()).toBe(SidebarViewState.TreeView);
    expect(vscode.commands.executeCommand).toHaveBeenCalledWith(
      'setContext',
      'gitlab.sidebarView',
      SidebarViewState.TreeView,
    );
  });

  it('falls back to list view for invalid saved state', async () => {
    const context = createExtensionContext();
    await context.globalState.update('gitlab.sidebarViewState', 'invalid');

    await initSidebarViewState(context);

    expect(getSidebarViewState()).toBe(SidebarViewState.ListView);
  });

  it('persists changes to global state', async () => {
    const context = createExtensionContext();
    await initSidebarViewState(context);

    await setSidebarViewState(SidebarViewState.TreeView);

    expect(context.globalState.get('gitlab.sidebarViewState')).toBe(SidebarViewState.TreeView);
    expect(vscode.commands.executeCommand).toHaveBeenLastCalledWith(
      'setContext',
      'gitlab.sidebarView',
      SidebarViewState.TreeView,
    );
  });
});
