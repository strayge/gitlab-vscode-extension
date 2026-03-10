import * as vscode from 'vscode';

const eventEmitter = new vscode.EventEmitter<void>();
const SIDEBAR_VIEW_STATE_KEY = 'gitlab.sidebarViewState';

export const onSidebarViewStateChange = eventEmitter.event;

export const enum SidebarViewState {
  ListView = 'list',
  TreeView = 'tree',
}

let state: SidebarViewState = SidebarViewState.ListView;

let stateStorage: vscode.Memento | undefined;

const isSidebarViewState = (value: unknown): value is SidebarViewState =>
  value === SidebarViewState.ListView || value === SidebarViewState.TreeView;

export const getSidebarViewState = (): SidebarViewState => state;

export const initSidebarViewState = async (context: vscode.ExtensionContext): Promise<void> => {
  stateStorage = context.globalState;
  const storedState = stateStorage.get<string>(SIDEBAR_VIEW_STATE_KEY);
  state = isSidebarViewState(storedState) ? storedState : SidebarViewState.ListView;
  await vscode.commands.executeCommand('setContext', 'gitlab.sidebarView', state);
};

export const setSidebarViewState = async (newState: SidebarViewState): Promise<void> => {
  state = newState;
  await stateStorage?.update(SIDEBAR_VIEW_STATE_KEY, state);
  await vscode.commands.executeCommand('setContext', 'gitlab.sidebarView', state);
  eventEmitter.fire();
};
