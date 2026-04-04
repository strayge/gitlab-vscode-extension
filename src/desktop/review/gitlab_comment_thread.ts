import assert from 'assert';
import * as vscode from 'vscode';
import { GitLabService } from '../gitlab/gitlab_service';
import { GqlTextDiffDiscussion } from '../gitlab/graphql/get_discussions';
import { GqlNote, GqlTextDiffNote } from '../gitlab/graphql/shared';
import { GitLabComment } from './gitlab_comment';
import { commentThreadRegistry } from './comment_thread_registry';

const firstNoteFrom = (discussion: GqlTextDiffDiscussion): GqlTextDiffNote => {
  const note = discussion.notes.nodes[0];
  assert(note, 'discussion should contain at least one note');
  return note;
};

const isDiffNote = (note: GqlNote): note is GqlTextDiffNote =>
  Boolean(note.position && note.position.positionType === 'text');

export class GitLabCommentThread {
  #vsThread: vscode.CommentThread;

  #gqlDiscussion: GqlTextDiffDiscussion;

  #gitlabService: GitLabService;

  #mr: RestMr;

  /** Has a side-effect of populating the vsThread with all comments */
  constructor(
    vsThread: vscode.CommentThread,
    gqlDiscussion: GqlTextDiffDiscussion,
    gitlabService: GitLabService,
    mr: RestMr,
  ) {
    this.#vsThread = vsThread;
    this.#gqlDiscussion = gqlDiscussion;
    this.#gitlabService = gitlabService;
    this.#mr = mr;
    // SIDE-EFFECT
    this.#vsThread.comments = gqlDiscussion.notes.nodes.map(note =>
      GitLabComment.fromGqlNote(note, this),
    );
    this.#vsThread.collapsibleState = gqlDiscussion.resolved
      ? vscode.CommentThreadCollapsibleState.Collapsed
      : vscode.CommentThreadCollapsibleState.Expanded;
    this.#vsThread.canReply = firstNoteFrom(gqlDiscussion).userPermissions.createNote;
    this.#vsThread.state = gqlDiscussion.resolved
      ? vscode.CommentThreadState.Resolved
      : vscode.CommentThreadState.Unresolved;
    this.#updateThreadContext();
    commentThreadRegistry.register(gqlDiscussion.replyId, this.#vsThread);
  }

  async toggleResolved(): Promise<void> {
    const newState =
      this.#vsThread.state === vscode.CommentThreadState.Resolved
        ? vscode.CommentThreadState.Unresolved
        : vscode.CommentThreadState.Resolved;

    await this.#gitlabService.setResolved(
      this.#gqlDiscussion.replyId,
      newState === vscode.CommentThreadState.Resolved,
    );

    this.#vsThread.state = newState;
    this.#updateThreadContext();
  }

  #allowedToResolve(): boolean {
    const [firstNote] = this.#gqlDiscussion.notes.nodes;
    assert(firstNote);
    return firstNote.userPermissions.resolveNote;
  }

  async deleteComment(comment: GitLabComment): Promise<void> {
    await this.#gitlabService.deleteNote(comment.id);
    this.#vsThread.comments = this.#vsThread.comments.filter(c => {
      if (c instanceof GitLabComment) return c.id !== comment.id;
      return true;
    });
    if (this.#vsThread.comments.length === 0) {
      commentThreadRegistry.unregister(this.#gqlDiscussion.replyId);
      this.#vsThread.dispose();
    }
  }

  startEdit(comment: GitLabComment): void {
    this.#changeOneComment(comment.id, c =>
      c.withMode(vscode.CommentMode.Editing).setOriginalBody(),
    );
  }

  cancelEdit(comment: GitLabComment): void {
    this.#changeOneComment(comment.id, c => c.withMode(vscode.CommentMode.Preview).renderBody());
  }

  async submitEdit(comment: GitLabComment): Promise<void> {
    await this.#gitlabService.updateNoteBody(
      comment.id,
      comment.getBodyAsText(),
      comment.gqlNote.body, // this is what we think is the latest version stored in API
      this.#mr,
    );
    this.#changeOneComment(comment.id, c =>
      c.markBodyAsSubmitted().withMode(vscode.CommentMode.Preview),
    );
  }

  async reply(text: string): Promise<void> {
    const note = await this.#gitlabService.createNote(this.#mr, text, this.#gqlDiscussion.replyId);
    assert(isDiffNote(note));
    this.#vsThread.comments = [...this.#vsThread.comments, GitLabComment.fromGqlNote(note, this)];
    // prevent mutating existing API response by making deeper copy
    this.#gqlDiscussion = {
      ...this.#gqlDiscussion,
      notes: {
        nodes: [...this.#gqlDiscussion.notes.nodes, note],
      },
    };
  }

  #changeOneComment(id: string, changeFn: (c: GitLabComment) => GitLabComment): void {
    this.#vsThread.comments = this.#vsThread.comments.map(c => {
      if (c instanceof GitLabComment && c.id === id) {
        return changeFn(c);
      }
      return c;
    });
  }

  #updateThreadContext() {
    // when user doesn't have permission to resolve the discussion we don't show the
    // resolve/unresolve buttons at all (`context` stays `undefined`) because otherwise
    // user would be presented with buttons that don't do anything when clicked
    if (this.#gqlDiscussion.resolvable && this.#allowedToResolve()) {
      this.#vsThread.contextValue =
        this.#vsThread.state === vscode.CommentThreadState.Resolved ? 'resolved' : 'unresolved';
    }
  }
}
