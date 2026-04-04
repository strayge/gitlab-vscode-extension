import * as vscode from 'vscode';
import { commentThreadRegistry } from './comment_thread_registry';
import { commentControllerProvider } from './comment_controller_provider';

jest.mock('./comment_thread_registry');

describe('CommentControllerProvider', () => {
  it('clears thread registry when replacing an existing controller', () => {
    const existingController = {
      dispose: jest.fn(),
    } as unknown as vscode.CommentController;
    commentControllerProvider.controllers['group/project!1'] = existingController;
    const createdController = {} as vscode.CommentController;
    jest.spyOn(vscode.comments, 'createCommentController').mockReturnValue(createdController);

    const controller = commentControllerProvider.borrowCommentController('group/project!1', 'title');

    expect(commentThreadRegistry.clear).toHaveBeenCalled();
    expect(existingController.dispose).toHaveBeenCalled();
    expect(controller).toBe(createdController);
  });
});
