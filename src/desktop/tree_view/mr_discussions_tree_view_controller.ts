import * as vscode from 'vscode';
import { MrDiscussionsDataProvider } from './mr_discussions_data_provider';
import { ItemModel } from './items/item_model';

export class MrDiscussionsTreeViewController {
  readonly #treeView: vscode.TreeView<ItemModel | vscode.TreeItem>;

  readonly #dataProvider: MrDiscussionsDataProvider;

  constructor(
    treeView: vscode.TreeView<ItemModel | vscode.TreeItem>,
    dataProvider: MrDiscussionsDataProvider,
  ) {
    this.#treeView = treeView;
    this.#dataProvider = dataProvider;
  }

  async setAllFileGroupsExpanded(isExpanded: boolean): Promise<void> {
    this.#dataProvider.setAllFileGroupsExpanded(isExpanded);

    if (!isExpanded) {
      await vscode.commands.executeCommand('workbench.actions.treeView.mrDiscussions.collapseAll');
      return;
    }

    const fileGroups = await this.#dataProvider.getVisibleFileGroups();
    for (const fileGroup of fileGroups) {
      await this.#treeView.reveal(fileGroup, {
        select: false,
        focus: false,
        expand: true,
      });
    }
  }
}
