import * as vscode from 'vscode';
import { dirname, basename } from 'path';
import { USER_COMMANDS } from '../../command_names';
import { ItemModel } from './item_model';
import { MrDiscussionRowItem } from './mr_discussion_row_item';

const discussionCountLabel = (count: number): string => `${count} ${count === 1 ? 'thread' : 'threads'}`;

export const mrDiscussionFileGroupItemId = (mrId: number, path: string): string =>
  `mr-discussion-file:${mrId}:${path}`;

export class MrDiscussionFileGroupItem extends ItemModel {
  readonly #mr: RestMr;

  readonly #path: string;

  readonly #discussionItems: MrDiscussionRowItem[];

  #collapsibleState: vscode.TreeItemCollapsibleState;

  readonly #baseFileUri: vscode.Uri;

  readonly #headFileUri: vscode.Uri;

  readonly #iconResourceUri: vscode.Uri;

  constructor(
    mr: RestMr,
    path: string,
    discussionItems: MrDiscussionRowItem[],
    collapsibleState: vscode.TreeItemCollapsibleState,
    baseFileUri: vscode.Uri,
    headFileUri: vscode.Uri,
    iconResourceUri: vscode.Uri,
  ) {
    super();
    this.#mr = mr;
    this.#path = path;
    this.#discussionItems = discussionItems;
    this.#collapsibleState = collapsibleState;
    this.#baseFileUri = baseFileUri;
    this.#headFileUri = headFileUri;
    this.#iconResourceUri = iconResourceUri;
  }

  async getChildren(): Promise<MrDiscussionRowItem[]> {
    return this.#discussionItems;
  }

  get path(): string {
    return this.#path;
  }

  get mr(): RestMr {
    return this.#mr;
  }

  setCollapsibleState(state: vscode.TreeItemCollapsibleState): void {
    this.#collapsibleState = state;
  }

  get baseFileUri(): vscode.Uri {
    return this.#baseFileUri;
  }

  get headFileUri(): vscode.Uri {
    return this.#headFileUri;
  }

  getTreeItem(): vscode.TreeItem {
    const item = new vscode.TreeItem(basename(this.#path), this.#collapsibleState);
    item.id = mrDiscussionFileGroupItemId(this.#mr.id, this.#path);
    item.description = [dirname(this.#path) === '.' ? undefined : dirname(this.#path), discussionCountLabel(this.#discussionItems.length)]
      .filter(Boolean)
      .join(' · ');
    item.resourceUri = this.#iconResourceUri;
    item.iconPath = vscode.ThemeIcon.File;
    item.contextValue = 'mr-discussion-file-group';
    item.tooltip = this.#path;
    item.command = {
      title: 'Open Merge Request Diff',
      command: USER_COMMANDS.OPEN_MR_DISCUSSION_DIFF,
      arguments: [this],
    };
    return item;
  }
}
