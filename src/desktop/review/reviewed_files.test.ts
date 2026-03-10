import { InMemoryMemento } from '../../../test/integration/test_infrastructure/in_memory_memento';
import { mr, projectInRepository } from '../test_utils/entities';
import {
  ReviewedFilesService,
  createReviewedFileFingerprint,
  createReviewedFileId,
} from './reviewed_files';

describe('reviewed_files', () => {
  const renamedDiff: RestDiffFile = {
    old_path: 'README.md',
    new_path: 'README1.md',
    a_mode: '100644',
    b_mode: '100644',
    new_file: false,
    deleted_file: false,
    renamed_file: true,
    diff: '',
  };

  const modifiedDiff: RestDiffFile = {
    old_path: 'src/test.js',
    new_path: 'src/test.js',
    a_mode: '100644',
    b_mode: '100644',
    new_file: false,
    deleted_file: false,
    renamed_file: false,
    diff: '@@ -1 +1 @@\n-old\n+new\n',
  };

  it('builds a stable file identity from old and new paths', () => {
    expect(createReviewedFileId(modifiedDiff)).toBe(
      '{"new_path":"src/test.js","old_path":"src/test.js"}',
    );
  });

  it('includes modes and rename flags in the fingerprint', () => {
    expect(createReviewedFileFingerprint(renamedDiff)).toBe(
      '{"a_mode":"100644","b_mode":"100644","deleted_file":false,"diff":"","new_file":false,"new_path":"README1.md","old_path":"README.md","renamed_file":true}',
    );
  });

  describe('syncWithDiffs', () => {
    let service: ReviewedFilesService;

    beforeEach(() => {
      service = new ReviewedFilesService(new InMemoryMemento());
    });

    it('keeps a newly reviewed file reviewed when diff is unchanged', async () => {
      await service.setReviewed(projectInRepository, mr, modifiedDiff, true);

      const state = await service.syncWithDiffs(projectInRepository, mr, [modifiedDiff]);

      expect(state.files[createReviewedFileId(modifiedDiff)]).toEqual({
        fingerprint: createReviewedFileFingerprint(modifiedDiff),
        reviewed: true,
      });
    });

    it('preserves reviewed state when an unrelated file changes in the MR', async () => {
      const unrelatedDiff: RestDiffFile = {
        ...renamedDiff,
        old_path: 'docs/old.md',
        new_path: 'docs/new.md',
      };

      await service.setReviewed(projectInRepository, mr, modifiedDiff, true);

      const state = await service.syncWithDiffs(projectInRepository, mr, [modifiedDiff, unrelatedDiff]);

      expect(state.files[createReviewedFileId(modifiedDiff)].reviewed).toBe(true);
      expect(state.files[createReviewedFileId(unrelatedDiff)].reviewed).toBe(false);
    });

    it('clears reviewed state when the same file changes in the MR', async () => {
      await service.setReviewed(projectInRepository, mr, modifiedDiff, true);

      const changedDiff: RestDiffFile = {
        ...modifiedDiff,
        diff: '@@ -1 +1 @@\n-old\n+newer\n',
      };

      const state = await service.syncWithDiffs(projectInRepository, mr, [changedDiff]);

      expect(state.files[createReviewedFileId(changedDiff)].reviewed).toBe(false);
    });

    it('clears reviewed state for rename-only changes', async () => {
      await service.setReviewed(projectInRepository, mr, renamedDiff, true);

      const changedRenameDiff: RestDiffFile = {
        ...renamedDiff,
        new_path: 'README2.md',
      };

      const state = await service.syncWithDiffs(projectInRepository, mr, [changedRenameDiff]);

      expect(state.files[createReviewedFileId(changedRenameDiff)].reviewed).toBe(false);
    });

    it('drops files that disappear from the latest diff list', async () => {
      await service.setReviewed(projectInRepository, mr, modifiedDiff, true);
      await service.setReviewed(projectInRepository, mr, renamedDiff, true);

      const state = await service.syncWithDiffs(projectInRepository, mr, [modifiedDiff]);

      expect(state.files[createReviewedFileId(modifiedDiff)]).toBeDefined();
      expect(state.files[createReviewedFileId(renamedDiff)]).toBeUndefined();
    });
  });
});
