import * as vscode from 'vscode';
import { avatarCacheService } from '../gitlab/avatar_cache';
import { getGitLabService } from '../gitlab/get_gitlab_service';
import { GitLabService } from '../gitlab/gitlab_service';
import { mrCache } from '../gitlab/mr_cache';
import { mr, projectInRepository, mrVersion } from '../test_utils/entities';
import {
  discussionOnDiff,
  multipleNotes,
  systemNote,
} from '../../../test/integration/fixtures/graphql/discussions';
import { USER_COMMANDS } from '../command_names';
import { createFakePartial } from '../../common/test_utils/create_fake_partial';
import { MrDiscussionFileGroupItem } from './items/mr_discussion_file_group_item';
import { MrDiscussionsDataProvider } from './mr_discussions_data_provider';

const createBranchState = (mergeRequest: RestMr | undefined = mr) => ({
  type: 'branch' as const,
  mr: mergeRequest,
  pipeline: undefined,
  jobs: [],
  issues: [],
  projectInRepository,
  userInitiated: false,
});

const firstTreeItemChild = async (treeProvider: MrDiscussionsDataProvider) => {
  const [, child] = await treeProvider.getChildren(undefined);
  return treeProvider.getTreeItem(child);
};

jest.mock('../gitlab/get_gitlab_service');
jest.mock('../gitlab/avatar_cache');
jest.mock('../gitlab/mr_cache');

let onStateChangedHandler: ((state: unknown) => void) | undefined;

jest.mock('../current_branch_refresher', () => ({
  currentBranchRefresher: {
    onStateChanged: jest.fn((handler: (state: unknown) => void) => {
      onStateChangedHandler = handler;
      return { dispose: jest.fn() };
    }),
  },
}));

describe('MrDiscussionsDataProvider', () => {
  let provider: MrDiscussionsDataProvider;

  beforeEach(() => {
    onStateChangedHandler = undefined;
    jest.mocked(getGitLabService).mockReturnValue(
      createFakePartial<GitLabService>({
        getDiscussions: jest.fn().mockResolvedValue([]),
      }),
    );
    jest.mocked(mrCache.reloadMr).mockResolvedValue({ mr, mrVersion });
    jest.mocked(avatarCacheService.getAvatarUri).mockResolvedValue(undefined);
    provider = new MrDiscussionsDataProvider();
  });

  afterEach(() => {
    provider.dispose();
  });

  it('renders a loading placeholder before branch state is available', async () => {
    const [item] = await provider.getChildren(undefined);
    const treeItem = provider.getTreeItem(item);

    expect(treeItem.label).toBe('Loading merge request discussions...');
    expect(treeItem.iconPath).toStrictEqual(new vscode.ThemeIcon('loading~spin'));
  });

  it('renders a placeholder when there is no merge request for the branch', async () => {
    onStateChangedHandler?.({
      type: 'branch',
      mr: undefined,
      pipeline: undefined,
      jobs: [],
      issues: [],
      projectInRepository,
      userInitiated: false,
    });

    const [item] = await provider.getChildren(undefined);
    const treeItem = provider.getTreeItem(item);

    expect(treeItem.label).toBe('No merge request found');
  });

  it('renders grouped MR discussion tree items for text diff discussions only', async () => {
    const renamedPathDiscussionBase = {
      ...discussionOnDiff,
      replyId: 'gid://gitlab/DiffDiscussion/renamed-file-old-path',
      createdAt: '2020-12-17T17:20:14Z',
      notes: {
        ...discussionOnDiff.notes,
        nodes: [
          {
            ...discussionOnDiff.notes.nodes[0],
            id: 'gid://gitlab/DiffNote/renamed-file-old-path',
            position: {
              ...discussionOnDiff.notes.nodes[0].position,
              filePath: 'old_file.js',
              oldPath: 'old_file.js',
              newPath: 'new_file.js',
            },
          },
        ],
      },
    };
    const renamedPathDiscussion = {
      ...discussionOnDiff,
      replyId: 'gid://gitlab/DiffDiscussion/renamed-file-new-path',
      createdAt: '2020-12-17T17:22:14Z',
      notes: {
        ...discussionOnDiff.notes,
        nodes: [
          {
            ...discussionOnDiff.notes.nodes[0],
            id: 'gid://gitlab/DiffNote/renamed-file-new-path',
            body: 'Second thread on the renamed file',
            position: {
              ...discussionOnDiff.notes.nodes[0].position,
              filePath: 'new_file.js',
              oldPath: 'old_file.js',
              newPath: 'new_file.js',
              oldLine: null,
              newLine: 7,
            },
          },
        ],
      },
    };
    const rootFileDiscussion = {
      ...multipleNotes,
      replyId: 'gid://gitlab/DiffDiscussion/root-file',
      createdAt: '2020-12-17T17:23:14Z',
      notes: {
        ...multipleNotes.notes,
        nodes: [
          {
            ...discussionOnDiff.notes.nodes[0],
            id: 'gid://gitlab/DiffNote/root-file',
            body: 'CI root file discussion',
            author: {
              ...discussionOnDiff.notes.nodes[0].author,
              avatarUrl: 'https://example.com/root-file.png',
            },
            position: {
              ...discussionOnDiff.notes.nodes[0].position,
              filePath: '.gitlab-ci.yml',
              oldPath: '.gitlab-ci.yml',
              newPath: '.gitlab-ci.yml',
            },
          },
          {
            ...multipleNotes.notes.nodes[1],
            id: 'gid://gitlab/DiscussionNote/root-file-reply',
          },
        ],
      },
    };
    jest.mocked(getGitLabService).mockReturnValue(
      createFakePartial<GitLabService>({
        getDiscussions: jest
          .fn()
          .mockResolvedValue([
            systemNote,
            renamedPathDiscussionBase,
            renamedPathDiscussion,
            rootFileDiscussion,
          ]),
      }),
    );
    const cachedAvatarUri = vscode.Uri.file('/tmp/root-file.png');
    jest.mocked(avatarCacheService.getAvatarUri).mockImplementation(async avatarUrl =>
      avatarUrl === 'https://example.com/root-file.png' ? cachedAvatarUri : undefined,
    );

    onStateChangedHandler?.(createBranchState());

    const [infoItem, ...children] = await provider.getChildren(undefined);
    const treeItem = provider.getTreeItem(infoItem);
    const firstGroupTreeItem = provider.getTreeItem(children[0]);
    const secondGroupTreeItem = provider.getTreeItem(children[1]);
    const renamedFileDiscussionRows = await provider.getChildren(children[1] as never);
    const renamedFileFirstRow = provider.getTreeItem(renamedFileDiscussionRows[0]);
    const rootFileDiscussionRows = await provider.getChildren(children[0] as never);
    const rootFileRow = provider.getTreeItem(rootFileDiscussionRows[0]);

    expect(treeItem.label).toBe(`!${mr.iid} ${mr.title}`);
    expect(treeItem.description).toBe('Current merge request');
    expect(treeItem.collapsibleState).toBe(vscode.TreeItemCollapsibleState.None);
    expect(firstGroupTreeItem.label).toBe('.gitlab-ci.yml');
    expect(firstGroupTreeItem.description).toBe('1 thread');
    expect(secondGroupTreeItem.label).toBe('new_file.js');
    expect(secondGroupTreeItem.description).toBe('2 threads');
    expect(firstGroupTreeItem.resourceUri).toEqual(
      vscode.Uri.joinPath(vscode.Uri.file(projectInRepository.pointer.repository.rootFsPath), '.gitlab-ci.yml'),
    );
    expect(renamedFileFirstRow.label).toBe(
      '● This is the core improvement. `NoteBody` sends the `note.body` to our `/api/v4/markdown` endpoint to...',
    );
    expect(String(renamedFileFirstRow.label)).not.toContain('\n');
    expect(rootFileRow.label).toBe('● CI root file discussion');
    expect(rootFileRow.description).toBe('1 reply · 5 years ago');
    expect(rootFileRow.iconPath).toEqual(cachedAvatarUri);
    expect(rootFileRow.command).toEqual({
      title: 'Open Merge Request Diff',
      command: USER_COMMANDS.OPEN_MR_DISCUSSION_DIFF,
      arguments: [rootFileDiscussionRows[0]],
    });
    expect(avatarCacheService.getAvatarUri).toHaveBeenCalledWith('https://example.com/root-file.png');
  });

  it('adds file group open-diff commands and discussion row resolve context', async () => {
    jest.mocked(getGitLabService).mockReturnValue(
      createFakePartial<GitLabService>({
        getDiscussions: jest.fn().mockResolvedValue([discussionOnDiff]),
      }),
    );

    onStateChangedHandler?.(createBranchState());

    const [, fileGroup] = await provider.getChildren(undefined);
    const fileGroupTreeItem = provider.getTreeItem(fileGroup);
    const [row] = await provider.getChildren(fileGroup as never);
    const rowTreeItem = provider.getTreeItem(row);

    expect(fileGroupTreeItem.command).toEqual({
      title: 'Open Merge Request Diff',
      command: USER_COMMANDS.OPEN_MR_DISCUSSION_DIFF,
      arguments: [fileGroup],
    });
    expect(rowTreeItem.contextValue).toBe('mr-discussion-row;mr-discussion-unresolved');
    expect(rowTreeItem.label).toBe(
      '● This is the core improvement. `NoteBody` sends the `note.body` to our `/api/v4/markdown` endpoint to...',
    );
    expect(rowTreeItem.description).toBe('5 years ago');
  });

  it('can render a flat list sorted by latest activity while hiding resolved discussions', async () => {
    jest.mocked(getGitLabService).mockReturnValue(
      createFakePartial<GitLabService>({
        getDiscussions: jest.fn().mockResolvedValue([
          {
            ...discussionOnDiff,
            replyId: 'older-unresolved',
            createdAt: '2020-12-17T17:20:14Z',
          },
          {
            ...discussionOnDiff,
            replyId: 'newer-unresolved',
            createdAt: '2020-12-17T17:22:14Z',
            notes: {
              ...discussionOnDiff.notes,
              nodes: [
                {
                  ...discussionOnDiff.notes.nodes[0],
                  id: 'newer-unresolved-note',
                  createdAt: '2020-12-17T17:25:14Z',
                },
              ],
            },
          },
          {
            ...discussionOnDiff,
            replyId: 'resolved-discussion',
            resolved: true,
          },
        ]),
      }),
    );

    provider.setViewOptions({ grouping: 'flat', sort: 'updated', showResolved: false });
    onStateChangedHandler?.(createBranchState());

    const [, ...rows] = await provider.getChildren(undefined);

    expect(rows).toHaveLength(2);
    expect(provider.getTreeItem(rows[0]).id).toContain('newer-unresolved');
    expect(provider.getTreeItem(rows[1]).id).toContain('older-unresolved');
  });

  it('sorts grouped file nodes by latest activity when updated sort is selected', async () => {
    jest.mocked(getGitLabService).mockReturnValue(
      createFakePartial<GitLabService>({
        getDiscussions: jest.fn().mockResolvedValue([
          {
            ...discussionOnDiff,
            replyId: 'older-group-latest',
            notes: {
              ...discussionOnDiff.notes,
              nodes: [
                {
                  ...discussionOnDiff.notes.nodes[0],
                  id: 'older-group-latest-note',
                  position: {
                    ...discussionOnDiff.notes.nodes[0].position,
                    filePath: 'older.ts',
                    oldPath: 'older.ts',
                    newPath: 'older.ts',
                  },
                  createdAt: '2020-12-17T17:10:00Z',
                },
              ],
            },
          },
          {
            ...discussionOnDiff,
            replyId: 'older-group-older',
            notes: {
              ...discussionOnDiff.notes,
              nodes: [
                {
                  ...discussionOnDiff.notes.nodes[0],
                  id: 'older-group-older-note',
                  position: {
                    ...discussionOnDiff.notes.nodes[0].position,
                    filePath: 'older.ts',
                    oldPath: 'older.ts',
                    newPath: 'older.ts',
                  },
                  createdAt: '2020-12-17T17:00:00Z',
                },
              ],
            },
          },
          {
            ...discussionOnDiff,
            replyId: 'newer-group',
            notes: {
              ...discussionOnDiff.notes,
              nodes: [
                {
                  ...discussionOnDiff.notes.nodes[0],
                  id: 'newer-group-note',
                  position: {
                    ...discussionOnDiff.notes.nodes[0].position,
                    filePath: 'newer.ts',
                    oldPath: 'newer.ts',
                    newPath: 'newer.ts',
                  },
                  createdAt: '2020-12-17T17:20:00Z',
                },
              ],
            },
          },
        ]),
      }),
    );

    provider.setViewOptions({ grouping: 'file', sort: 'updated', showResolved: true });
    onStateChangedHandler?.(createBranchState());

    const [, ...rows] = await provider.getChildren(undefined);

    expect(provider.getTreeItem(rows[0]).label).toBe('newer.ts');
    expect(provider.getTreeItem(rows[1]).label).toBe('older.ts');
  });

  it('updates the unresolved badge count from all fetched discussions', async () => {
    const badgeUpdate = jest.fn();
    provider.setViewBadgeUpdate(badgeUpdate);
    jest.mocked(getGitLabService).mockReturnValue(
      createFakePartial<GitLabService>({
        getDiscussions: jest.fn().mockResolvedValue([
          discussionOnDiff,
          { ...discussionOnDiff, replyId: 'resolved', resolved: true },
        ]),
      }),
    );

    onStateChangedHandler?.(createBranchState());

    await provider.getChildren(undefined);

    expect(badgeUpdate).toHaveBeenCalledWith(1);
  });

  it('clears the unresolved badge when discussions become unavailable', async () => {
    const badgeUpdate = jest.fn();
    provider.setViewBadgeUpdate(badgeUpdate);

    onStateChangedHandler?.(createBranchState());
    await provider.getChildren(undefined);

    onStateChangedHandler?.({ type: 'invalid' });
    await provider.getChildren(undefined);

    expect(badgeUpdate).toHaveBeenCalledWith(0);
  });

  it('falls back to the default discussion icon when avatar lookup misses', async () => {
    jest.mocked(getGitLabService).mockReturnValue(
      createFakePartial<GitLabService>({
        getDiscussions: jest.fn().mockResolvedValue([discussionOnDiff]),
      }),
    );
    jest.mocked(avatarCacheService.getAvatarUri).mockResolvedValue(undefined);

    onStateChangedHandler?.(createBranchState());

    const [, fileGroup] = await provider.getChildren(undefined);
    const [row] = await provider.getChildren(fileGroup as never);
    const treeItem = provider.getTreeItem(row);

    expect(treeItem.iconPath).toStrictEqual(new vscode.ThemeIcon('comment-discussion'));
  });

  it('renders an empty-state child when the MR has no text diff discussions', async () => {
    jest.mocked(getGitLabService).mockReturnValue(
      createFakePartial<GitLabService>({
        getDiscussions: jest.fn().mockResolvedValue([systemNote, multipleNotes]),
      }),
    );

    onStateChangedHandler?.(createBranchState());

    const [, child] = await provider.getChildren(undefined);

    expect(provider.getTreeItem(child).label).toBe('No text diff discussions found');
  });

  it('renders a filtered empty-state message when all text discussions are hidden', async () => {
    jest.mocked(getGitLabService).mockReturnValue(
      createFakePartial<GitLabService>({
        getDiscussions: jest.fn().mockResolvedValue([{ ...discussionOnDiff, resolved: true }]),
      }),
    );

    provider.setViewOptions({ grouping: 'file', sort: 'line', showResolved: false });
    onStateChangedHandler?.(createBranchState());

    const [, child] = await provider.getChildren(undefined);

    expect(provider.getTreeItem(child).label).toBe('All text diff discussions are hidden by the current filter');
  });

  it('renders an unavailable placeholder for invalid branch state without an error', async () => {
    onStateChangedHandler?.({ type: 'invalid' });

    const [item] = await provider.getChildren(undefined);
    const treeItem = provider.getTreeItem(item);

    expect(treeItem.label).toBe('Merge request discussions are unavailable for the current branch.');
  });

  it('seeds file groups collapsed only when all discussions are resolved', async () => {
    jest.mocked(getGitLabService).mockReturnValue(
      createFakePartial<GitLabService>({
        getDiscussions: jest.fn().mockResolvedValue([
          {
            ...discussionOnDiff,
            replyId: 'gid://gitlab/DiffDiscussion/resolved-file',
            resolved: true,
            notes: {
              ...discussionOnDiff.notes,
              nodes: [
                {
                  ...discussionOnDiff.notes.nodes[0],
                  id: 'gid://gitlab/DiffNote/resolved-file',
                  position: {
                    ...discussionOnDiff.notes.nodes[0].position,
                    filePath: 'resolved.js',
                    oldPath: 'resolved.js',
                    newPath: 'resolved.js',
                  },
                },
              ],
            },
          },
          {
            ...discussionOnDiff,
            replyId: 'gid://gitlab/DiffDiscussion/unresolved-file',
            resolved: false,
            notes: {
              ...discussionOnDiff.notes,
              nodes: [
                {
                  ...discussionOnDiff.notes.nodes[0],
                  id: 'gid://gitlab/DiffNote/unresolved-file',
                  position: {
                    ...discussionOnDiff.notes.nodes[0].position,
                    filePath: 'unresolved.js',
                    oldPath: 'unresolved.js',
                    newPath: 'unresolved.js',
                  },
                },
              ],
            },
          },
        ]),
      }),
    );

    onStateChangedHandler?.(createBranchState());

    const [, ...children] = await provider.getChildren(undefined);
    const resolvedFile = provider.getTreeItem(children[0]);
    const unresolvedFile = provider.getTreeItem(children[1]);

    expect(resolvedFile.label).toBe('resolved.js');
    expect(resolvedFile.collapsibleState).toBe(vscode.TreeItemCollapsibleState.Collapsed);
    expect(unresolvedFile.label).toBe('unresolved.js');
    expect(unresolvedFile.collapsibleState).toBe(vscode.TreeItemCollapsibleState.Expanded);
  });

  it('persists file group expansion across refreshes and resets it when MR context changes', async () => {
    jest.mocked(getGitLabService).mockReturnValue(
      createFakePartial<GitLabService>({
        getDiscussions: jest.fn().mockResolvedValue([
          {
            ...discussionOnDiff,
            resolved: true,
            notes: {
              ...discussionOnDiff.notes,
              nodes: [
                {
                  ...discussionOnDiff.notes.nodes[0],
                  position: {
                    ...discussionOnDiff.notes.nodes[0].position,
                    filePath: 'persisted.js',
                    oldPath: 'persisted.js',
                    newPath: 'persisted.js',
                  },
                },
              ],
            },
          },
        ]),
      }),
    );

    onStateChangedHandler?.(createBranchState());

    let fileGroup = await firstTreeItemChild(provider);
    const [, ...children] = await provider.getChildren(undefined);
    expect(fileGroup.collapsibleState).toBe(vscode.TreeItemCollapsibleState.Collapsed);

    const [persistedFileGroup] = children;
    provider.setFileGroupExpanded(persistedFileGroup as MrDiscussionFileGroupItem, true);
    provider.refresh();

    fileGroup = await firstTreeItemChild(provider);
    expect(fileGroup.collapsibleState).toBe(vscode.TreeItemCollapsibleState.Expanded);

    onStateChangedHandler?.({ type: 'invalid' });
    onStateChangedHandler?.(createBranchState());

    fileGroup = await firstTreeItemChild(provider);
    expect(fileGroup.collapsibleState).toBe(vscode.TreeItemCollapsibleState.Collapsed);

    provider.setFileGroupExpanded(persistedFileGroup as MrDiscussionFileGroupItem, true);
    onStateChangedHandler?.(createBranchState({ ...mr, id: mr.id + 1, iid: 999 }));

    fileGroup = await firstTreeItemChild(provider);
    expect(fileGroup.collapsibleState).toBe(vscode.TreeItemCollapsibleState.Collapsed);
  });

  it('can expand and collapse all grouped file nodes', async () => {
    jest.mocked(getGitLabService).mockReturnValue(
      createFakePartial<GitLabService>({
        getDiscussions: jest.fn().mockResolvedValue([
          {
            ...discussionOnDiff,
            replyId: 'file-a',
            notes: {
              ...discussionOnDiff.notes,
              nodes: [
                {
                  ...discussionOnDiff.notes.nodes[0],
                  id: 'file-a-note',
                  position: {
                    ...discussionOnDiff.notes.nodes[0].position,
                    filePath: 'file-a.ts',
                    oldPath: 'file-a.ts',
                    newPath: 'file-a.ts',
                  },
                },
              ],
            },
          },
          {
            ...discussionOnDiff,
            replyId: 'file-b',
            notes: {
              ...discussionOnDiff.notes,
              nodes: [
                {
                  ...discussionOnDiff.notes.nodes[0],
                  id: 'file-b-note',
                  position: {
                    ...discussionOnDiff.notes.nodes[0].position,
                    filePath: 'file-b.yml',
                    oldPath: 'file-b.yml',
                    newPath: 'file-b.yml',
                  },
                },
              ],
            },
          },
        ]),
      }),
    );

    onStateChangedHandler?.(createBranchState());

    const [, ...children] = await provider.getChildren(undefined);

    provider.setAllFileGroupsExpanded(false);

    expect(provider.getTreeItem(children[0]).collapsibleState).toBe(vscode.TreeItemCollapsibleState.Collapsed);
    expect(provider.getTreeItem(children[1]).collapsibleState).toBe(vscode.TreeItemCollapsibleState.Collapsed);

    provider.setAllFileGroupsExpanded(true);

    expect(provider.getTreeItem(children[0]).collapsibleState).toBe(vscode.TreeItemCollapsibleState.Expanded);
    expect(provider.getTreeItem(children[1]).collapsibleState).toBe(vscode.TreeItemCollapsibleState.Expanded);
  });

  it('keeps previously loaded discussions visible while same-MR refresh is in flight', async () => {
    let resolveDiscussions: ((value: unknown[]) => void) | undefined;
    const getDiscussions = jest
      .fn()
      .mockResolvedValueOnce([discussionOnDiff])
      .mockImplementationOnce(
        () =>
          new Promise(resolve => {
            resolveDiscussions = resolve;
          }),
      );

    jest.mocked(getGitLabService).mockReturnValue(
      createFakePartial<GitLabService>({
        getDiscussions,
      }),
    );

    onStateChangedHandler?.(createBranchState());

    const [, initialFileGroupRoot] = await provider.getChildren(undefined);
    let initialFileGroup = initialFileGroupRoot;
    expect(provider.getTreeItem(initialFileGroup).label).toBe('LabelNoteOld.vue');

    onStateChangedHandler?.(createBranchState());

    [, initialFileGroup] = await provider.getChildren(undefined);
    expect(provider.getTreeItem(initialFileGroup).label).toBe('LabelNoteOld.vue');

    resolveDiscussions?.([
      {
        ...discussionOnDiff,
        replyId: 'gid://gitlab/DiffDiscussion/refreshed-file',
        notes: {
          ...discussionOnDiff.notes,
          nodes: [
            {
              ...discussionOnDiff.notes.nodes[0],
              id: 'gid://gitlab/DiffNote/refreshed-file',
              position: {
                ...discussionOnDiff.notes.nodes[0].position,
                filePath: 'refreshed.js',
                oldPath: 'refreshed.js',
                newPath: 'refreshed.js',
              },
            },
          ],
        },
      },
    ]);

    await getDiscussions.mock.results[1]?.value;
    expect(getDiscussions).toHaveBeenCalledTimes(2);
  });
});
