import assert from 'assert';
import * as vscode from 'vscode';
import { MODIFIED } from '../constants';
import { GqlDiscussion, GqlTextDiffDiscussion } from '../gitlab/graphql/get_discussions';
import { GqlTextDiffNote } from '../gitlab/graphql/shared';
import { toReviewUri } from '../review/review_uri';
import { commitFromPosition, pathFromPosition } from '../review/gql_position_parser';
import { findDiffWithPath } from '../review/utils/find_diff_with_path';
import { getChangeType } from './items/changed_file_item';

export interface GroupedTextDiffDiscussions {
  canonicalPath: string;
  discussions: GqlTextDiffDiscussion[];
}

export const isTextDiffDiscussion = (discussion: GqlDiscussion): discussion is GqlTextDiffDiscussion => {
  const firstNote = discussion.notes.nodes[0];
  return firstNote?.position?.positionType === 'text';
};

export const firstNoteFrom = (discussion: GqlTextDiffDiscussion): GqlTextDiffNote => {
  const note = discussion.notes.nodes[0];
  assert(note, 'discussion should contain at least one note');
  return note;
};

export const normalizeDiscussionPath = (path: string): string => path.replace(/^\/+/u, '');

export const canonicalPathForDiscussion = (
  repositoryRoot: string,
  mr: RestMr,
  mrVersion: RestMrVersion,
  discussion: GqlTextDiffDiscussion,
): string => {
  const firstNote = firstNoteFrom(discussion);
  const rawPath = pathFromPosition(firstNote.position);
  const diff = findDiffWithPath(mrVersion.diffs, rawPath);
  const canonicalPath = diff?.new_path || diff?.old_path || rawPath;

  return normalizeDiscussionPath(
    toReviewUri({
      path: canonicalPath,
      commit: commitFromPosition(firstNote.position),
      exists: true,
      repositoryRoot,
      projectId: mr.project_id,
      mrId: mr.id,
      changeType: diff ? getChangeType(diff) : MODIFIED,
    }).path,
  );
};

export const reviewUrisForMrDiscussionPath = (
  repositoryRoot: string,
  mr: RestMr,
  mrVersion: RestMrVersion,
  path: string,
): { baseFileUri: vscode.Uri; headFileUri: vscode.Uri } => {
  const normalizedPath = normalizeDiscussionPath(path);
  const diff = findDiffWithPath(mrVersion.diffs, normalizedPath);
  const canonicalPath = diff?.new_path || diff?.old_path || normalizedPath;
  const changeType = diff ? getChangeType(diff) : MODIFIED;

  return {
    baseFileUri: toReviewUri({
      path: diff?.old_path || canonicalPath,
      commit: mrVersion.base_commit_sha,
      exists: diff ? !diff.new_file : true,
      repositoryRoot,
      projectId: mr.project_id,
      mrId: mr.id,
      changeType,
    }),
    headFileUri: toReviewUri({
      path: diff?.new_path || canonicalPath,
      commit: mrVersion.head_commit_sha,
      exists: diff ? !diff.deleted_file : true,
      repositoryRoot,
      projectId: mr.project_id,
      mrId: mr.id,
      changeType,
    }),
  };
};

export const groupDiscussionsByCanonicalPath = (
  repositoryRoot: string,
  mr: RestMr,
  mrVersion: RestMrVersion,
  discussions: GqlTextDiffDiscussion[],
): GroupedTextDiffDiscussions[] => {
  const grouped = new Map<string, GqlTextDiffDiscussion[]>();

  discussions.forEach(discussion => {
    const canonicalPath = canonicalPathForDiscussion(repositoryRoot, mr, mrVersion, discussion);
    const existing = grouped.get(canonicalPath);
    if (existing) {
      existing.push(discussion);
      return;
    }

    grouped.set(canonicalPath, [discussion]);
  });

  return [...grouped.entries()]
    .sort(([leftPath], [rightPath]) => leftPath.localeCompare(rightPath))
    .map(([canonicalPath, groupedDiscussions]) => ({
      canonicalPath,
      discussions: groupedDiscussions.sort((left, right) => left.createdAt.localeCompare(right.createdAt)),
    }));
};

const collapseWhitespace = (value: string): string => value.replace(/\s+/gu, ' ').trim();

export const summarizeDiscussion = (discussion: GqlTextDiffDiscussion, maxLength = 120): string => {
  const firstNote = firstNoteFrom(discussion);
  const authorName = firstNote.author.name;
  const body = collapseWhitespace(firstNote.body) || 'Comment';
  const summary = `${authorName}: ${body}`;

  if (summary.length <= maxLength) return summary;

  const truncated = summary.slice(0, Math.max(0, maxLength - 3));
  const lastWordBoundary = truncated.lastIndexOf(' ');

  return `${(lastWordBoundary > 0 ? truncated.slice(0, lastWordBoundary) : truncated).trimEnd()}...`;
};
