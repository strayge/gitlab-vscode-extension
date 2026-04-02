import * as vscode from 'vscode';
import {
  DISCUSSION_STATE_NONE,
  DISCUSSION_STATE_QUERY_KEY,
  DISCUSSION_STATE_RESOLVED,
  DISCUSSION_STATE_UNRESOLVED,
} from '../constants';
import { decorations, discussionDecorationProvider } from './discussion_decoration_provider';

describe('discussionDecorationProvider', () => {
  it.each`
    discussionState                  | decoration
    ${DISCUSSION_STATE_UNRESOLVED}   | ${decorations[DISCUSSION_STATE_UNRESOLVED]}
    ${DISCUSSION_STATE_RESOLVED}     | ${decorations[DISCUSSION_STATE_RESOLVED]}
    ${DISCUSSION_STATE_NONE}         | ${undefined}
    ${undefined}                     | ${undefined}
  `('maps discussion state $discussionState to a decoration', async ({ discussionState, decoration }) => {
    const query = discussionState
      ? `?${DISCUSSION_STATE_QUERY_KEY}=${discussionState}`
      : '';
    const uri: vscode.Uri = vscode.Uri.file(`./test${query}`);
    const { token } = new vscode.CancellationTokenSource();

    const returnValue = await discussionDecorationProvider.provideFileDecoration(uri, token);

    expect(returnValue).toEqual(decoration);
  });

  it('ignores unrelated uris', async () => {
    const uri = vscode.Uri.parse(
      `gl-review://test/path?${DISCUSSION_STATE_QUERY_KEY}=${DISCUSSION_STATE_UNRESOLVED}`,
    );
    const { token } = new vscode.CancellationTokenSource();

    const decoration = await discussionDecorationProvider.provideFileDecoration(uri, token);

    expect(decoration).toBeUndefined();
  });
});
