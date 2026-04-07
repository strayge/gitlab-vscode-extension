import { TreeItem, TreeItemCheckboxState } from 'vscode';
import { DISCUSSION_STATE_NONE } from '../../constants';
import { diffFile, mr, mrVersion } from '../../test_utils/entities';
import { ChangedFileItem } from './changed_file_item';
import { ChangedFolderItem, FolderTreeItem } from './changed_folder_item';

const createFolderTreeItems = (files: string[], reviewedPaths: string[] = []): FolderTreeItem[] =>
  files.map(path => ({
    path,
    item: new ChangedFileItem(
      mr,
      {
        ...mrVersion,
        diffs: files.map(file => ({
          ...diffFile,
          old_path: file,
          new_path: file,
        })),
      },
      {
        ...diffFile,
        old_path: path,
        new_path: path,
      },
      '/repo',
      () => DISCUSSION_STATE_NONE,
      true,
      reviewedPaths.includes(path),
    ),
  }));

const checkIsFolder: (
  item: TreeItem,
  name: string,
  path: string,
) => asserts item is ChangedFolderItem = (item, name, path) => {
  expect(item).toBeInstanceOf(ChangedFolderItem);
  expect(item.label).toStrictEqual(name);
  expect(item.resourceUri?.path).toStrictEqual(path);
};

describe('ChangedFolderItem', () => {
  it('should parse single folder correctly', () => {
    const files = createFolderTreeItems(['folder/test.js']);

    let items = new ChangedFolderItem('', files).getChildren();
    expect(items).toHaveLength(1);
    checkIsFolder(items[0], 'folder', 'folder');

    items = items[0].getChildren();
    expect(items).toHaveLength(1);
    expect(items[0]).toStrictEqual(files[0].item);
  });

  it('should parse nested folders correctly', () => {
    const files = createFolderTreeItems(['folder1/folder2/folder3/folder4/folder5/test.txt']);

    let items = new ChangedFolderItem('', files).getChildren();
    expect(items).toHaveLength(1);
    checkIsFolder(
      items[0],
      'folder1/folder2/folder3/folder4/folder5',
      'folder1/folder2/folder3/folder4/folder5',
    );

    items = items[0].getChildren();
    expect(items).toHaveLength(1);
    expect(items[0]).toStrictEqual(files[0].item);
  });

  it('should parse only root files correctly', () => {
    const files = createFolderTreeItems(['file1', 'file2']);

    const items = new ChangedFolderItem('', files).getChildren();
    expect(items).toHaveLength(2);
    expect(items[0]).toStrictEqual(files[0].item);
    expect(items[1]).toStrictEqual(files[1].item);
  });

  it('should parse multiple files correctly', () => {
    const files = createFolderTreeItems([
      'folder1/file2',
      'folder2/folder3/folder4/folder5/file4',
      'folder2/folder3/file3',
      'file1',
    ]);

    const items = new ChangedFolderItem('', files).getChildren();
    expect(items).toHaveLength(3);
    checkIsFolder(items[0], 'folder1', 'folder1');
    checkIsFolder(items[1], 'folder2/folder3', 'folder2/folder3');
    expect(items[2]).toStrictEqual(files[3].item);

    const folder1 = items[0].getChildren();
    expect(folder1).toHaveLength(1);
    expect(folder1[0]).toStrictEqual(files[0].item);

    const folder3 = items[1].getChildren();
    expect(folder3).toHaveLength(2);
    checkIsFolder(folder3[0], 'folder4/folder5', 'folder2/folder3/folder4/folder5');
    expect(folder3[1]).toStrictEqual(files[2].item);

    const folder5 = folder3[0].getChildren();
    expect(folder5).toHaveLength(1);
    expect(folder5[0]).toStrictEqual(files[1].item);
  });

  it('checks a directory when all descendant files are reviewed', () => {
    const files = createFolderTreeItems(['folder/a.js', 'folder/nested/b.js'], [
      'folder/a.js',
      'folder/nested/b.js',
    ]);

    const [folder] = new ChangedFolderItem('', files).getChildren();

    expect(folder.checkboxState).toBe(TreeItemCheckboxState.Checked);
    expect(folder.resourceUri?.query).toBe('reviewed=true');
  });

  it('sets context for folder actions', () => {
    const files = createFolderTreeItems(['folder/a.js']);

    const [folder] = new ChangedFolderItem('', files).getChildren();

    expect(folder.contextValue).toBe('changed-folder-item');
  });

  it('leaves a directory unchecked when descendant file state is mixed', () => {
    const files = createFolderTreeItems(['folder/a.js', 'folder/nested/b.js'], ['folder/a.js']);

    const [folder] = new ChangedFolderItem('', files).getChildren();

    expect(folder.checkboxState).toBe(TreeItemCheckboxState.Unchecked);
  });

  it('returns all descendant file items recursively', () => {
    const files = createFolderTreeItems([
      'folder/a.js',
      'folder/nested/b.js',
      'folder/nested/deeper/c.js',
    ]);

    const [folder] = new ChangedFolderItem('', files).getChildren();

    expect((folder as ChangedFolderItem).getDescendantFileItems()).toEqual(
      files.map(file => file.item),
    );
  });

  it('tracks parent folders up the tree for descendant files', () => {
    const files = createFolderTreeItems(['folder/nested/deeper/a.js']);

    const [folder] = new ChangedFolderItem('', files).getChildren();
    const [file] = (folder as ChangedFolderItem).getChildren();

    expect((file as ChangedFileItem).getParentFolders().map(item => item.label)).toEqual([
      'folder/nested/deeper',
      '',
    ]);
  });
});
