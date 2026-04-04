import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import * as vscode from 'vscode';
import { USER_COMMANDS } from '../../command_names';
import { GqlTextDiffDiscussion } from '../../gitlab/graphql/get_discussions';
import { firstNoteFrom, summarizeDiscussion } from '../mr_discussions_tree';
import { ItemModel } from './item_model';

dayjs.extend(relativeTime);

const replyCountLabel = (discussion: GqlTextDiffDiscussion): string | undefined => {
  const replyCount = discussion.notes.nodes.length - 1;
  if (replyCount <= 0) return undefined;
  return `${replyCount} ${replyCount === 1 ? 'reply' : 'replies'}`;
};

const statusIconLabel = (discussion: GqlTextDiffDiscussion): string => {
  // Intentionally group non-resolvable threads with resolved ones in the compact list:
  // both states are effectively non-actionable from this panel, while unresolved+resolvable
  // threads are the ones we want to visually call out.
  if (!discussion.resolvable || discussion.resolved) {
    return '✓';
  }

  return '●';
};

const latestActivityLabel = (discussion: GqlTextDiffDiscussion): string => {
  const latestNote = discussion.notes.nodes.at(-1) ?? firstNoteFrom(discussion);
  return dayjs(latestNote.createdAt).fromNow();
};

export class MrDiscussionRowItem extends ItemModel {
  #discussion: GqlTextDiffDiscussion;

  readonly #mr: RestMr;

  readonly #avatarUri?: vscode.Uri;

  readonly #baseFileUri: vscode.Uri;

  readonly #headFileUri: vscode.Uri;

  readonly #path: string;

  constructor(
    mr: RestMr,
    path: string,
    discussion: GqlTextDiffDiscussion,
    baseFileUri: vscode.Uri,
    headFileUri: vscode.Uri,
    avatarUri?: vscode.Uri,
  ) {
    super();
    this.#discussion = discussion;
    this.#mr = mr;
    this.#path = path;
    this.#baseFileUri = baseFileUri;
    this.#headFileUri = headFileUri;
    this.#avatarUri = avatarUri;
  }

  async getChildren(): Promise<vscode.TreeItem[]> {
    return [];
  }

  get mr(): RestMr {
    return this.#mr;
  }

  get path(): string {
    return this.#path;
  }

  get replyId(): string {
    return this.#discussion.replyId;
  }

  get discussion(): GqlTextDiffDiscussion {
    return this.#discussion;
  }

  get line(): number | undefined {
    const firstNote = firstNoteFrom(this.#discussion);
    return firstNote.position.newLine ?? firstNote.position.oldLine ?? undefined;
  }

  get discussionWebUrl(): string {
    return firstNoteFrom(this.#discussion).url;
  }

  get baseFileUri(): vscode.Uri {
    return this.#baseFileUri;
  }

  get headFileUri(): vscode.Uri {
    return this.#headFileUri;
  }

  get canResolve(): boolean {
    const firstNote = firstNoteFrom(this.#discussion);
    return this.#discussion.resolvable && firstNote.userPermissions.resolveNote;
  }

  setResolved(resolved: boolean): void {
    this.#discussion = {
      ...this.#discussion,
      resolved,
    };
  }

  #contextValue(): string {
    if (!this.canResolve) {
      return 'mr-discussion-row';
    }

    return `mr-discussion-row;mr-discussion-${
      this.#discussion.resolved ? 'resolved' : 'unresolved'
    }`;
  }

  getTreeItem(): vscode.TreeItem {
    const firstNote = firstNoteFrom(this.#discussion);
    const latestActivity = latestActivityLabel(this.#discussion);
    const summaryWithoutAuthor = summarizeDiscussion(this.#discussion).replace(
      `${firstNote.author.name}: `,
      '',
    );
    const item = new vscode.TreeItem(
      `${statusIconLabel(this.#discussion)} ${summaryWithoutAuthor}`,
      vscode.TreeItemCollapsibleState.None,
    );
    item.id = `mr-discussion:${this.#mr.id}:${this.#discussion.replyId}`;
    item.description = [replyCountLabel(this.#discussion), latestActivity].filter(Boolean).join(' · ');
    item.iconPath = this.#avatarUri ?? new vscode.ThemeIcon('comment-discussion');
    item.contextValue = this.#contextValue();
    item.tooltip = `${firstNote.author.name} · ${latestActivity}\n\n${firstNote.body}`;
    item.command = {
      title: 'Open Merge Request Diff',
      command: USER_COMMANDS.OPEN_MR_DISCUSSION_DIFF,
      arguments: [this],
    };
    return item;
  }
}
