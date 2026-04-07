import { VS_COMMANDS } from '../../../common/command_names';
import {
  ADDED,
  CHANGE_TYPE_QUERY_KEY,
  DELETED,
  DISCUSSION_STATE_NONE,
  DISCUSSION_STATE_QUERY_KEY,
  DISCUSSION_STATE_RESOLVED,
  DISCUSSION_STATE_UNRESOLVED,
  MODIFIED,
  REVIEWED_QUERY_KEY,
  RENAMED,
} from '../../constants';
import { toReviewUri } from '../../review/review_uri';
import { diffFile, mr, mrVersion } from '../../test_utils/entities';
import { ChangedFileItem } from './changed_file_item';

describe('ChangedFileItem', () => {
  describe('image file', () => {
    const extensions = ['.jpg', '.png', '.mp3', '.webm'];

    it.each(extensions)('should show diff for changed %s file', extension => {
      const changedImageFile = { ...diffFile, new_path: `file${extension}` };
      const item = new ChangedFileItem(
        mr,
        mrVersion,
        changedImageFile,
        '/repo',
        () => DISCUSSION_STATE_NONE,
      );

      expect(item.command?.command).toBe(VS_COMMANDS.DIFF);
    });

    it.each(extensions)('should not show diff for new %s file', extension => {
      const path = `newfile${extension}`;
      const changedImageFile = {
        ...diffFile,
        renamed_file: false,
        new_file: true,
        old_path: `invalid${extension}`,
        new_path: path,
      };
      const item = new ChangedFileItem(
        mr,
        mrVersion,
        changedImageFile,
        '/repo',
        () => DISCUSSION_STATE_NONE,
      );

      expect(item.command?.command).toBe(VS_COMMANDS.OPEN);

      const [url] = item.command?.arguments ?? [];
      expect(url.path).toBe(path);
    });

    it.each(extensions)('should not show diff for deleted %s file', extension => {
      const path = `deleted${extension}`;
      const changedImageFile = {
        ...diffFile,
        renamed_file: false,
        deleted_file: true,
        old_path: path,
        new_path: `invalid${extension}`,
      };
      const item = new ChangedFileItem(
        mr,
        mrVersion,
        changedImageFile,
        '/repo',
        () => DISCUSSION_STATE_NONE,
      );

      expect(item.command?.command).toBe(VS_COMMANDS.OPEN);

      const [url] = item.command?.arguments ?? [];
      expect(url.path).toBe(path);
    });

    it.each`
      file                                                                          | changeType
      ${{ ...diffFile, new_file: true, deleted_file: false, renamed_file: false }}  | ${ADDED}
      ${{ ...diffFile, new_file: false, deleted_file: true, renamed_file: false }}  | ${DELETED}
      ${{ ...diffFile, new_file: false, deleted_file: false, renamed_file: true }}  | ${RENAMED}
      ${{ ...diffFile, new_file: false, deleted_file: false, renamed_file: false }} | ${MODIFIED}
    `('indicates change type $changeType', ({ file, changeType }) => {
      const item = new ChangedFileItem(mr, mrVersion, file, '/repo', () => DISCUSSION_STATE_NONE);

      expect(item.resourceUri?.query).toContain(`${CHANGE_TYPE_QUERY_KEY}=${changeType}`);
    });
  });

  describe('captures discussion state for the changes', () => {
    it('marks files without diff discussions', () => {
      const item = new ChangedFileItem(
        mr,
        mrVersion,
        diffFile,
        '/repository/fsPath',
        () => DISCUSSION_STATE_NONE,
      );

      expect(item.resourceUri?.query).toMatch(`${DISCUSSION_STATE_QUERY_KEY}=${DISCUSSION_STATE_NONE}`);
    });

    it('marks files with only resolved discussions', () => {
      const item = new ChangedFileItem(
        mr,
        mrVersion,
        diffFile,
        '/repository/fsPath',
        uri => (uri.path === diffFile.old_path ? DISCUSSION_STATE_RESOLVED : DISCUSSION_STATE_NONE),
      );

      expect(item.resourceUri?.query).toMatch(
        `${DISCUSSION_STATE_QUERY_KEY}=${DISCUSSION_STATE_RESOLVED}`,
      );
    });

    it('prefers unresolved state when any side has unresolved discussions', () => {
      const item = new ChangedFileItem(
        mr,
        mrVersion,
        diffFile,
        '/repository/fsPath',
        uri => {
          if (uri.path === diffFile.old_path) return DISCUSSION_STATE_RESOLVED;
          if (uri.path === diffFile.new_path) return DISCUSSION_STATE_UNRESOLVED;
          return DISCUSSION_STATE_NONE;
        },
      );

      expect(item.resourceUri?.query).toMatch(
        `${DISCUSSION_STATE_QUERY_KEY}=${DISCUSSION_STATE_UNRESOLVED}`,
      );
    });
  });

  describe('reviewed state', () => {
    it('adds reviewed metadata and checkbox state for reviewed files', () => {
      const item = new ChangedFileItem(
        mr,
        mrVersion,
        diffFile,
        '/repository/fsPath',
        () => DISCUSSION_STATE_NONE,
        true,
        true,
      );

      expect(item.resourceUri?.query).toMatch(`${REVIEWED_QUERY_KEY}=true`);
      expect(item.checkboxState).toBe(1);
    });

    it('marks unreviewed files as unchecked', () => {
      const item = new ChangedFileItem(
        mr,
        mrVersion,
        diffFile,
        '/repository/fsPath',
        () => DISCUSSION_STATE_NONE,
        true,
        false,
      );

      expect(item.resourceUri?.query).toMatch(`${REVIEWED_QUERY_KEY}=false`);
      expect(item.checkboxState).toBe(0);
    });

  });

  describe('intialization', () => {
    it('sets context and head and base URIs', () => {
      const item = new ChangedFileItem(
        mr,
        mrVersion,
        diffFile,
        '/repository/fsPath',
        () => DISCUSSION_STATE_NONE,
      );
      expect(item.baseFileUri).toEqual(
        toReviewUri({
          path: diffFile.old_path,
          exists: true,
          commit: mrVersion.base_commit_sha,
          repositoryRoot: '/repository/fsPath',
          projectId: mr.project_id,
          mrId: mr.id,
          changeType: RENAMED,
        }),
      );
      expect(item.headFileUri).toEqual(
        toReviewUri({
          path: diffFile.new_path,
          exists: true,
          commit: mrVersion.head_commit_sha,
          repositoryRoot: '/repository/fsPath',
          projectId: mr.project_id,
          mrId: mr.id,
          changeType: RENAMED,
        }),
      );
      expect(item.contextValue).toBe('changed-file-item');
    });
  });
});
