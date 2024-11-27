import * as vscode from 'vscode';
import { USER_COMMANDS } from '../command_names';
import { doNotAwait } from '../../common/utils/do_not_await';

export const runDuoWorkflowCommand = async () => {
  const goal = await vscode.window.showInputBox({
    prompt: 'Enter Workflow Goal',
    placeHolder: 'Type your workflow goal here...',
  });

  if (goal) {
    doNotAwait(vscode.window.showInformationMessage(`Running workflow for: ${goal}`));
    await vscode.commands.executeCommand(USER_COMMANDS.SHOW_DUO_WORKFLOW_WEBVIEW, { goal });
  }
};
