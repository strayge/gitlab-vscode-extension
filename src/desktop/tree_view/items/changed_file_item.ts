import { posix as path } from 'path';
import * as vscode from 'vscode';
import { isEmptyFileUri, toReviewUri, ChangeType } from '../../review/review_uri';
import { VS_COMMANDS } from '../../../common/command_names';
import { USER_COMMANDS } from '../../command_names';
import {
  ADDED,
  DELETED,
  RENAMED,
  MODIFIED,
  CHANGE_TYPE_QUERY_KEY,
  DISCUSSION_STATE_QUERY_KEY,
  DISCUSSION_STATE_NONE,
  DISCUSSION_STATE_RESOLVED,
  DISCUSSION_STATE_UNRESOLVED,
  REVIEWED_QUERY_KEY,
  type DiscussionState,
} from '../../constants';
import { ProjectInRepository } from '../../gitlab/new_project';
import { createReviewedFileId } from '../../review/reviewed_files';
import type { ChangedFolderItem } from './changed_folder_item';
import type { ItemModel } from './item_model';

export type DiscussionStateFn = (reviewUri: vscode.Uri) => DiscussionState;

const combineDiscussionStates = (...states: DiscussionState[]): DiscussionState => {
  if (states.includes(DISCUSSION_STATE_UNRESOLVED)) return DISCUSSION_STATE_UNRESOLVED;
  if (states.includes(DISCUSSION_STATE_RESOLVED)) return DISCUSSION_STATE_RESOLVED;
  return DISCUSSION_STATE_NONE;
};

export const getChangeType = (file: RestDiffFile): ChangeType => {
  if (file.new_file) return ADDED;
  if (file.deleted_file) return DELETED;
  if (file.renamed_file) return RENAMED;
  return MODIFIED;
};

// All extensions supported by VS Code's built-in Media Previewer.
// https://github.com/microsoft/vscode/blob/ba38f8a5eeb81c05dbdade3e1657e233d770f717/extensions/media-preview/package.json
const mediaExtensions = [
  '.jpg',
  '.jpe',
  '.jpeg',
  '.png',
  '.bmp',
  '.gif',
  '.ico',
  '.webp',
  '.avif',
  '.mp3',
  '.wav',
  '.ogg',
  '.oga',
  '.mp4',
  '.webm',
];
const looksLikeMedia = (filePath: string) =>
  mediaExtensions.includes(path.extname(filePath).toLowerCase());

const getBaseAndHeadUri = (
  mr: RestMr,
  mrVersion: RestMrVersion,
  file: RestDiffFile,
  repositoryPath: string,
) => {
  const commonParams = {
    repositoryRoot: repositoryPath,
    changeType: getChangeType(file),
    projectId: mr.project_id,
    mrId: mr.id,
  };
  const baseFileUri = toReviewUri({
    ...commonParams,
    path: file.old_path,
    exists: !file.new_file,
    commit: mrVersion.base_commit_sha,
  });
  const headFileUri = toReviewUri({
    ...commonParams,
    path: file.new_path,
    exists: !file.deleted_file,
    commit: mrVersion.head_commit_sha,
  });
  return { baseFileUri, headFileUri };
};

const changedFileTreeItemId = (
  mr: RestMr,
  repositoryPath: string,
  file: Pick<RestDiffFile, 'old_path' | 'new_path'>,
  treeIdPrefix?: string,
): string =>
  `${treeIdPrefix ?? `changed-file:${repositoryPath}:${mr.project_id}:${mr.id}`}:file:${createReviewedFileId(file)}`;

export class ChangedFileItem extends vscode.TreeItem {
  #parentFolder?: ChangedFolderItem;

  readonly #refreshTarget?: ItemModel | vscode.TreeItem;

  readonly mr: RestMr;

  readonly mrVersion: RestMrVersion;

  readonly file: RestDiffFile;

  readonly repositoryPath: string;

  readonly projectInRepository?: ProjectInRepository;

  headFileUri: vscode.Uri;

  baseFileUri: vscode.Uri;

  constructor(
    mr: RestMr,
    mrVersion: RestMrVersion,
    file: RestDiffFile,
    repositoryPath: string,
    discussionStateFor: DiscussionStateFn,
    shownInList = true,
    reviewed = false,
    projectInRepository?: ProjectInRepository,
    treeIdPrefix?: string,
    refreshTarget?: ItemModel | vscode.TreeItem,
  ) {
    super(vscode.Uri.file(file.new_path));
    this.mr = mr;
    this.mrVersion = mrVersion;
    this.file = file;
    this.repositoryPath = repositoryPath;
    this.#refreshTarget = refreshTarget;
    this.projectInRepository = projectInRepository;
    if (shownInList) {
      // we don't need the folder information if the item is in tree view
      this.description = path.dirname(`/${file.new_path}`).split('/').slice(1).join('/');
    }
    this.id = changedFileTreeItemId(mr, repositoryPath, file, treeIdPrefix);
    this.contextValue = 'changed-file-item';
    this.setReviewed(reviewed);
    const uris = getBaseAndHeadUri(mr, mrVersion, file, repositoryPath);
    this.headFileUri = uris.headFileUri;
    this.baseFileUri = uris.baseFileUri;
    const headIsEmpty = isEmptyFileUri(uris.headFileUri);
    const baseIsEmpty = isEmptyFileUri(uris.baseFileUri);
    const discussionState = combineDiscussionStates(
      discussionStateFor(this.baseFileUri),
      discussionStateFor(this.headFileUri),
    );
    const query = new URLSearchParams([
      [CHANGE_TYPE_QUERY_KEY, getChangeType(file)],
      [DISCUSSION_STATE_QUERY_KEY, discussionState],
      [REVIEWED_QUERY_KEY, String(reviewed)],
    ]).toString();
    this.resourceUri = this.resourceUri?.with({ query });

    if (looksLikeMedia(uris.headFileUri.path) && (headIsEmpty || baseIsEmpty)) {
      this.command = {
        title: 'Show changes',
        command: VS_COMMANDS.OPEN,
        arguments: [headIsEmpty ? this.baseFileUri : this.headFileUri],
      };
    } else {
      this.command = {
        title: 'Show changes',
        command: USER_COMMANDS.OPEN_CHANGED_FILE_DIFF,
        arguments: [this],
      };
    }
  }

  setParentFolder(parentFolder: ChangedFolderItem) {
    this.#parentFolder = parentFolder;
  }

  getParentFolders(): ChangedFolderItem[] {
    const parents: ChangedFolderItem[] = [];
    let current = this.#parentFolder;
    while (current) {
      parents.push(current);
      current = current.parentFolder;
    }

    return parents;
  }

  getRefreshTarget(): ItemModel | vscode.TreeItem | undefined {
    return this.#refreshTarget;
  }

  setReviewed(reviewed: boolean) {
    this.checkboxState = reviewed
      ? vscode.TreeItemCheckboxState.Checked
      : vscode.TreeItemCheckboxState.Unchecked;
    const params = new URLSearchParams(this.resourceUri?.query ?? '');
    params.set(REVIEWED_QUERY_KEY, String(reviewed));
    this.resourceUri = this.resourceUri?.with({ query: params.toString() });
  }
}
