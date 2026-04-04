import * as vscode from 'vscode';

class CommentThreadRegistry {
  #threadsByReplyId = new Map<string, vscode.CommentThread>();

  register(replyId: string, thread: vscode.CommentThread): void {
    this.#threadsByReplyId.set(replyId, thread);
  }

  unregister(replyId: string): void {
    this.#threadsByReplyId.delete(replyId);
  }

  get(replyId: string): vscode.CommentThread | undefined {
    return this.#threadsByReplyId.get(replyId);
  }

  clear(): void {
    this.#threadsByReplyId.clear();
  }
}

export const commentThreadRegistry = new CommentThreadRegistry();
