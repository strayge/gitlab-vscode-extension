import { mr, projectInRepository, mrVersion as cachedMrVersion } from '../test_utils/entities';
import { GqlTextDiffDiscussion } from '../gitlab/graphql/get_discussions';
import {
  discussionOnDiff,
  multipleNotes,
} from '../../../test/integration/fixtures/graphql/discussions';
import { fromReviewUri } from '../review/review_uri';
import { groupDiscussionsByCanonicalPath, reviewUrisForMrDiscussionPath } from './mr_discussions_tree';

describe('mr_discussions_tree', () => {
  it('groups discussions by canonical MR diff path', () => {
    const mrVersion: RestMrVersion = {
      id: 1,
      base_commit_sha: 'base',
      head_commit_sha: 'head',
      start_commit_sha: 'start',
      diffs: [
        {
          old_path: 'src/webview/src/components/LabelNoteOld.vue',
          new_path: 'src/webview/src/components/LabelNoteNew.vue',
          new_file: false,
          deleted_file: false,
          renamed_file: true,
          diff: '@@ -1 +1 @@\n-old\n+new\n',
        },
        {
          old_path: '.gitlab-ci.yml',
          new_path: '.gitlab-ci.yml',
          new_file: false,
          deleted_file: false,
          renamed_file: false,
          diff: '@@ -1 +1 @@\n-old\n+new\n',
        },
      ],
    };

    const rootFileDiscussion = {
      ...discussionOnDiff,
      replyId: 'gid://gitlab/DiffDiscussion/root-file',
      createdAt: '2020-12-17T17:21:14Z',
      notes: {
        ...discussionOnDiff.notes,
        nodes: [
          {
            ...discussionOnDiff.notes.nodes[0],
            id: 'gid://gitlab/DiffNote/root-file',
            position: {
              ...discussionOnDiff.notes.nodes[0].position,
              filePath: '.gitlab-ci.yml',
              oldPath: '.gitlab-ci.yml',
              newPath: '.gitlab-ci.yml',
            },
          },
        ],
      },
    } as GqlTextDiffDiscussion;

    const renamedPathUsingNewPath = {
      ...discussionOnDiff,
      replyId: 'gid://gitlab/DiffDiscussion/renamed-file-new-path',
      createdAt: '2020-12-17T17:22:14Z',
      notes: {
        ...discussionOnDiff.notes,
        nodes: [
          {
            ...discussionOnDiff.notes.nodes[0],
            id: 'gid://gitlab/DiffNote/renamed-file-new-path',
            position: {
              ...discussionOnDiff.notes.nodes[0].position,
              filePath: 'src/webview/src/components/LabelNoteNew.vue',
              oldPath: 'src/webview/src/components/LabelNoteOld.vue',
              newPath: 'src/webview/src/components/LabelNoteNew.vue',
              oldLine: null,
              newLine: 48,
            },
          },
        ],
      },
    } as GqlTextDiffDiscussion;

    const grouped = groupDiscussionsByCanonicalPath(
      projectInRepository.pointer.repository.rootFsPath,
      mr,
      mrVersion,
      [discussionOnDiff as GqlTextDiffDiscussion, renamedPathUsingNewPath, rootFileDiscussion],
    );

    expect(grouped).toEqual([
      {
        canonicalPath: '.gitlab-ci.yml',
        discussions: [rootFileDiscussion],
      },
      {
        canonicalPath: 'src/webview/src/components/LabelNoteNew.vue',
        discussions: [discussionOnDiff, renamedPathUsingNewPath],
      },
    ]);
  });

  it('sorts grouped discussions by creation time within a file', () => {
    const older = {
      ...multipleNotes,
      replyId: 'gid://gitlab/DiffDiscussion/older',
      createdAt: '2020-01-01T00:00:00Z',
      notes: {
        ...multipleNotes.notes,
        nodes: [
          {
            ...discussionOnDiff.notes.nodes[0],
            id: 'gid://gitlab/DiffNote/older',
          },
        ],
      },
    } as GqlTextDiffDiscussion;
    const newer = {
      ...multipleNotes,
      replyId: 'gid://gitlab/DiffDiscussion/newer',
      createdAt: '2021-01-01T00:00:00Z',
      notes: {
        ...multipleNotes.notes,
        nodes: [
          {
            ...discussionOnDiff.notes.nodes[0],
            id: 'gid://gitlab/DiffNote/newer',
          },
        ],
      },
    } as GqlTextDiffDiscussion;

    const grouped = groupDiscussionsByCanonicalPath(
      projectInRepository.pointer.repository.rootFsPath,
      mr,
      {
        id: 1,
        base_commit_sha: 'base',
        head_commit_sha: 'head',
        start_commit_sha: 'start',
        diffs: [],
      },
      [newer, older],
    );

    expect(grouped[0].discussions).toEqual([older, newer]);
  });

  it('keeps same-name files in different directories separated by canonical path', () => {
    const mrVersion: RestMrVersion = {
      id: 1,
      base_commit_sha: 'base',
      head_commit_sha: 'head',
      start_commit_sha: 'start',
      diffs: [
        {
          old_path: 'src/a/index.ts',
          new_path: 'src/a/index.ts',
          new_file: false,
          deleted_file: false,
          renamed_file: false,
          diff: '@@ -1 +1 @@\n-old\n+new\n',
        },
        {
          old_path: 'src/b/index.ts',
          new_path: 'src/b/index.ts',
          new_file: false,
          deleted_file: false,
          renamed_file: false,
          diff: '@@ -1 +1 @@\n-old\n+new\n',
        },
      ],
    };

    const firstDirectoryDiscussion = {
      ...discussionOnDiff,
      replyId: 'gid://gitlab/DiffDiscussion/src-a-index',
      notes: {
        ...discussionOnDiff.notes,
        nodes: [
          {
            ...discussionOnDiff.notes.nodes[0],
            id: 'gid://gitlab/DiffNote/src-a-index',
            position: {
              ...discussionOnDiff.notes.nodes[0].position,
              filePath: 'src/a/index.ts',
              oldPath: 'src/a/index.ts',
              newPath: 'src/a/index.ts',
            },
          },
        ],
      },
    } as GqlTextDiffDiscussion;

    const secondDirectoryDiscussion = {
      ...discussionOnDiff,
      replyId: 'gid://gitlab/DiffDiscussion/src-b-index',
      notes: {
        ...discussionOnDiff.notes,
        nodes: [
          {
            ...discussionOnDiff.notes.nodes[0],
            id: 'gid://gitlab/DiffNote/src-b-index',
            position: {
              ...discussionOnDiff.notes.nodes[0].position,
              filePath: 'src/b/index.ts',
              oldPath: 'src/b/index.ts',
              newPath: 'src/b/index.ts',
            },
          },
        ],
      },
    } as GqlTextDiffDiscussion;

    const grouped = groupDiscussionsByCanonicalPath(
      projectInRepository.pointer.repository.rootFsPath,
      mr,
      mrVersion,
      [firstDirectoryDiscussion, secondDirectoryDiscussion],
    );

    expect(grouped).toEqual([
      {
        canonicalPath: 'src/a/index.ts',
        discussions: [firstDirectoryDiscussion],
      },
      {
        canonicalPath: 'src/b/index.ts',
        discussions: [secondDirectoryDiscussion],
      },
    ]);
  });

  it('creates review URIs for a grouped discussion path from the MR diff', () => {
    const uris = reviewUrisForMrDiscussionPath(
      projectInRepository.pointer.repository.rootFsPath,
      mr,
      cachedMrVersion,
      'new_file.js',
    );

    expect(fromReviewUri(uris.baseFileUri)).toMatchObject({
      path: 'old_file.js',
      commit: cachedMrVersion.base_commit_sha,
      mrId: mr.id,
      projectId: mr.project_id,
    });
    expect(fromReviewUri(uris.headFileUri)).toMatchObject({
      path: 'new_file.js',
      commit: cachedMrVersion.head_commit_sha,
      mrId: mr.id,
      projectId: mr.project_id,
    });
  });
});
