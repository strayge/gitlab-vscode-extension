import * as vscode from 'vscode';
import { DISCUSSION_STATE_NONE } from '../constants';
import { diffFile, mr, mrVersion } from '../test_utils/entities';
import { ChangedFileItem } from '../tree_view/items/changed_file_item';
import { ChangedFolderItem } from '../tree_view/items/changed_folder_item';
import { copyPathToClipboard } from './copy_path_to_clipboard';

describe('copyPathToClipboard', () => {
  it('copies changed file path relative to repository root', async () => {
    const item = new ChangedFileItem(mr, mrVersion, diffFile, '/repo', () => DISCUSSION_STATE_NONE);

    await copyPathToClipboard(item);

    expect(vscode.env.clipboard.writeText).toHaveBeenCalledWith('new_file.js');
  });

  it('copies changed folder path relative to repository root', async () => {
    const fileItem = new ChangedFileItem(
      mr,
      mrVersion,
      { ...diffFile, old_path: 'folder/new_file.js', new_path: 'folder/new_file.js' },
      '/repo',
      () => DISCUSSION_STATE_NONE,
    );
    const [folder] = new ChangedFolderItem('', [{ path: 'folder/new_file.js', item: fileItem }]).getChildren();

    await copyPathToClipboard(folder as ChangedFolderItem);

    expect(vscode.env.clipboard.writeText).toHaveBeenCalledWith('folder');
  });
});
