import * as vscode from 'vscode';
import { VS_COMMANDS } from '../../common/command_names';
import { USER_COMMANDS } from '../command_names';
import { ChangedFileItem } from '../tree_view/items/changed_file_item';

export const openChangedFileDiff = async (item: ChangedFileItem): Promise<void> => {
  await vscode.commands.executeCommand(
    VS_COMMANDS.DIFF,
    item.baseFileUri,
    item.headFileUri,
    `${item.file.new_path.split('/').at(-1)} (!${item.mr.iid})`,
  );
};

export const changedFileDiffCommand = (item: ChangedFileItem): vscode.Command => ({
  title: 'Show changes',
  command: USER_COMMANDS.OPEN_CHANGED_FILE_DIFF,
  arguments: [item],
});
