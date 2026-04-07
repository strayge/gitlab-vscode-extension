import * as vscode from 'vscode';
import { DISCUSSION_STATE_NONE } from '../constants';
import { createFakePartial } from '../../common/test_utils/create_fake_partial';
import { mr, mrVersion } from '../test_utils/entities';
import { applyReviewedFileCheckboxStateChange } from './reviewed_file_checkbox_state';
import { ChangedFileItem } from './items/changed_file_item';
import { ChangedFolderItem } from './items/changed_folder_item';
import { ItemModel } from './items/item_model';

describe('applyReviewedFileCheckboxStateChange', () => {
  it('refreshes only the file and owning MR subtree target', async () => {
    const mrItem = createFakePartial<ItemModel>({
      getTreeItem: () => new vscode.TreeItem('MR item'),
    });
    const nestedFile = new ChangedFileItem(
      mr,
      mrVersion,
      {
        ...mrVersion.diffs[0],
        old_path: 'integration/src/actions/product.py',
        new_path: 'integration/src/actions/product.py',
        renamed_file: false,
      },
      '/repo',
      () => DISCUSSION_STATE_NONE,
      true,
      false,
      undefined,
      undefined,
      mrItem,
    );
    const root = new ChangedFolderItem('', [{ path: 'integration/src/actions/product.py', item: nestedFile }]);
    root.getChildren();
    const refreshedItems: (vscode.TreeItem | ItemModel)[] = [];

    await applyReviewedFileCheckboxStateChange(
      {
        items: [[nestedFile, vscode.TreeItemCheckboxState.Checked]],
      } as never,
      item => {
        refreshedItems.push(item);
      },
      async () => {},
    );

    expect(root.isSyntheticRoot).toBe(true);
    expect(refreshedItems).toContain(nestedFile);
    expect(refreshedItems).toContain(mrItem);
    expect(refreshedItems).toHaveLength(2);
    expect(refreshedItems).not.toContain(root);
  });
});
