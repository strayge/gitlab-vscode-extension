import {
  DISCUSSION_STATE_QUERY_KEY,
  DISCUSSION_STATE_NONE,
  DISCUSSION_STATE_RESOLVED,
  DISCUSSION_STATE_UNRESOLVED,
  type DiscussionState,
} from '../constants';

import * as vscode from 'vscode';

const RESOLVED_DISCUSSION_BADGE = '🗹';
const UNRESOLVED_DISCUSSION_BADGE = '🗨';

export const decorations: Record<Exclude<DiscussionState, typeof DISCUSSION_STATE_NONE>, vscode.FileDecoration> = {
  [DISCUSSION_STATE_RESOLVED]: {
    badge: RESOLVED_DISCUSSION_BADGE,
    tooltip: 'All discussions resolved',
  },
  [DISCUSSION_STATE_UNRESOLVED]: {
    badge: UNRESOLVED_DISCUSSION_BADGE,
    tooltip: 'Contains unresolved discussions',
  },
};

export const discussionDecorationProvider: vscode.FileDecorationProvider = {
  provideFileDecoration: uri => {
    if (uri.scheme !== 'file') {
      return undefined;
    }
    const params = new URLSearchParams(uri.query);
    const discussionState = params.get(DISCUSSION_STATE_QUERY_KEY) as DiscussionState | null;
    if (!discussionState || discussionState === DISCUSSION_STATE_NONE) {
      return undefined;
    }
    return decorations[discussionState];
  },
};
