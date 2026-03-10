import * as vscode from 'vscode';
import {
  CURRENT_BRANCH_MR_REVIEWED_FILES_STORAGE_KEY,
} from '../constants';
import { ProjectInRepository } from '../gitlab/new_project';
import { jsonStringifyWithSortedKeys } from '../utils/json_stringify_with_sorted_keys';

export interface ReviewedFileState {
  fingerprint: string;
  reviewed: boolean;
}

export interface ReviewedFilesState {
  version: 1;
  files: Record<string, ReviewedFileState>;
}

type ReviewedFilesStorage = Record<string, ReviewedFilesState>;

const createEmptyState = (): ReviewedFilesState => ({ version: 1, files: {} });

export const createReviewedFileId = (diff: Pick<RestDiffFile, 'old_path' | 'new_path'>): string =>
  jsonStringifyWithSortedKeys({ old_path: diff.old_path, new_path: diff.new_path });

export const createReviewedFileFingerprint = (diff: RestDiffFile): string =>
  jsonStringifyWithSortedKeys({
    a_mode: diff.a_mode,
    b_mode: diff.b_mode,
    deleted_file: diff.deleted_file,
    diff: diff.diff,
    new_file: diff.new_file,
    new_path: diff.new_path,
    old_path: diff.old_path,
    renamed_file: diff.renamed_file,
  });

const isReviewedFileState = (value: unknown): value is ReviewedFileState => {
  if (!value || typeof value !== 'object') return false;

  const candidate = value as ReviewedFileState;
  return typeof candidate.fingerprint === 'string' && typeof candidate.reviewed === 'boolean';
};

const isReviewedFilesState = (value: unknown): value is ReviewedFilesState => {
  if (!value || typeof value !== 'object') return false;

  const candidate = value as ReviewedFilesState;
  if (candidate.version !== 1 || !candidate.files || typeof candidate.files !== 'object') return false;

  return Object.values(candidate.files).every(isReviewedFileState);
};

export class ReviewedFilesService {
  readonly #workspaceState: vscode.Memento;

  #storage?: ReviewedFilesStorage;

  #saveQueue: Promise<void> = Promise.resolve();

  constructor(workspaceState: vscode.Memento) {
    this.#workspaceState = workspaceState;
  }

  #getMergeRequestStorageKey(projectInRepository: ProjectInRepository, mr: RestMr): string {
    return jsonStringifyWithSortedKeys({
      mrId: mr.id,
      projectId: projectInRepository.project.restId,
      repositoryRoot: projectInRepository.pointer.repository.rootFsPath,
    });
  }

  #getStorage(): ReviewedFilesStorage {
    if (!this.#storage) {
      this.#storage = this.#workspaceState.get<ReviewedFilesStorage>(
        CURRENT_BRANCH_MR_REVIEWED_FILES_STORAGE_KEY,
        {},
      );
    }

    return this.#storage;
  }

  #saveStorage(storage: ReviewedFilesStorage): Promise<void> {
    const snapshot = JSON.parse(JSON.stringify(storage)) as ReviewedFilesStorage;
    this.#saveQueue = this.#saveQueue.then(async () => {
      await this.#workspaceState.update(CURRENT_BRANCH_MR_REVIEWED_FILES_STORAGE_KEY, snapshot);
    });

    return this.#saveQueue;
  }

  readState(projectInRepository: ProjectInRepository, mr: RestMr): ReviewedFilesState {
    const state = this.#getStorage()[this.#getMergeRequestStorageKey(projectInRepository, mr)];
    return isReviewedFilesState(state) ? state : createEmptyState();
  }

  getReviewedState(
    projectInRepository: ProjectInRepository,
    mr: RestMr,
    diff: RestDiffFile,
  ): ReviewedFileState | undefined {
    const fileId = createReviewedFileId(diff);
    return this.readState(projectInRepository, mr).files[fileId];
  }

  async setReviewed(
    projectInRepository: ProjectInRepository,
    mr: RestMr,
    diff: RestDiffFile,
    reviewed: boolean,
  ): Promise<void> {
    const storage = this.#getStorage();
    const mrKey = this.#getMergeRequestStorageKey(projectInRepository, mr);
    const fileId = createReviewedFileId(diff);
    const state = this.readState(projectInRepository, mr);

    state.files[fileId] = {
      fingerprint: createReviewedFileFingerprint(diff),
      reviewed,
    };
    storage[mrKey] = state;

    await this.#saveStorage(storage);
  }

  async syncWithDiffs(
    projectInRepository: ProjectInRepository,
    mr: RestMr,
    diffs: RestDiffFile[],
  ): Promise<ReviewedFilesState> {
    const storage = this.#getStorage();
    const mrKey = this.#getMergeRequestStorageKey(projectInRepository, mr);
    const previousState = this.readState(projectInRepository, mr);
    const nextState = createEmptyState();

    diffs.forEach(diff => {
      const fileId = createReviewedFileId(diff);
      const fingerprint = createReviewedFileFingerprint(diff);
      const previousFileState = previousState.files[fileId];

      nextState.files[fileId] = {
        fingerprint,
        reviewed: previousFileState?.fingerprint === fingerprint ? previousFileState.reviewed : false,
      };
    });

    storage[mrKey] = nextState;
    await this.#saveStorage(storage);

    return nextState;
  }
}
