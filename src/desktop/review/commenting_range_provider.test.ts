import * as vscode from 'vscode';
import { diffFile, mr, mrVersion } from '../test_utils/entities';
import { MODIFIED } from '../constants';
import { CommentingRangeProvider } from './commenting_range_provider';
import { toReviewUri } from './review_uri';

describe('CommentingRangeProvider', () => {
  let commentingRangeProvider: CommentingRangeProvider;
  const commonUriParams = {
    mrId: mr.id,
    projectId: mr.project_id,
    repositoryRoot: '/',
    changeType: MODIFIED,
  };

  const oldFileUrl = toReviewUri({
    ...commonUriParams,
    commit: mrVersion.base_commit_sha,
    path: diffFile.old_path,
    exists: true,
  });

  const newFileUri = toReviewUri({
    ...commonUriParams,
    commit: mrVersion.head_commit_sha,
    path: diffFile.new_path,
    exists: true,
  });

  beforeEach(() => {
    commentingRangeProvider = new CommentingRangeProvider(mr, mrVersion);
  });

  it('returns empty array for different URI schema', () => {
    const testDocument = {
      uri: vscode.Uri.parse('https://example.com'),
    } as vscode.TextDocument;
    expect(commentingRangeProvider.provideCommentingRanges(testDocument)).toEqual([]);
  });

  it('returns full range (all lines in the document) for old file', () => {
    const testDocument = {
      uri: oldFileUrl,
      lineCount: 200,
      lineAt: () => ({
        isEmptyOrWhitespace: false,
      }),
    } as unknown as vscode.TextDocument;
    expect(commentingRangeProvider.provideCommentingRanges(testDocument)).toEqual([
      new vscode.Range(new vscode.Position(0, 0), new vscode.Position(199, 0)),
    ]);
  });

  it('returns range without the last line for old file if the last line is empty', () => {
    const testDocument = {
      uri: oldFileUrl,
      lineCount: 200,
      lineAt: () => ({
        isEmptyOrWhitespace: true,
      }),
    } as unknown as vscode.TextDocument;
    expect(commentingRangeProvider.provideCommentingRanges(testDocument)).toEqual([
      new vscode.Range(new vscode.Position(0, 0), new vscode.Position(198, 0)),
    ]);
  });

  it('returns full range (all lines in the document) for new file', () => {
    const testDocument = {
      uri: newFileUri,
      lineCount: 150,
      lineAt: () => ({
        isEmptyOrWhitespace: false,
      }),
    } as unknown as vscode.TextDocument;
    expect(commentingRangeProvider.provideCommentingRanges(testDocument)).toEqual([
      new vscode.Range(new vscode.Position(0, 0), new vscode.Position(149, 0)),
    ]);
  });

  it('returns range without the last line for new file if the last line is empty', () => {
    const testDocument = {
      uri: newFileUri,
      lineCount: 150,
      lineAt: () => ({
        isEmptyOrWhitespace: true,
      }),
    } as unknown as vscode.TextDocument;
    expect(commentingRangeProvider.provideCommentingRanges(testDocument)).toEqual([
      new vscode.Range(new vscode.Position(0, 0), new vscode.Position(148, 0)),
    ]);
  });
});
