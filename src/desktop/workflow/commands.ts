import * as vscode from 'vscode';
import { USER_COMMANDS } from '../command_names';
import { CONFIG_NAMESPACE } from '../../common/constants';
import { doNotAwait } from '../../common/utils/do_not_await';

enum WorkflowType {
  SEARCH_AND_REPLACE = 'search_and_replace',
  SOFTWARE_DEVELOPMENT = 'software_development',
}

export const runDuoWorkflowCommand = async () => {
  const goal = await vscode.window.showInputBox({
    prompt: 'Enter Workflow Goal',
    placeHolder: 'Type your workflow goal here...',
  });

  if (goal) {
    const config = vscode.workspace.getConfiguration(CONFIG_NAMESPACE);
    const workflowType =
      config.get<string>('duo.workflow.graph') || WorkflowType.SOFTWARE_DEVELOPMENT;

    doNotAwait(vscode.window.showInformationMessage(`Running workflow for: ${goal}`));
    await vscode.commands.executeCommand(USER_COMMANDS.DUO_AGENT_PLATFORM_SHOW_WEBVIEW, {
      goal,
      type: workflowType,
    });
  }
};

export const runDuoWorkflowSearchCommand = async () => {
  const path = await vscode.window.showInputBox({
    prompt: 'Enter directory path to scan ',
    placeHolder: 'Type the directory path here...',
  });

  if (path) {
    doNotAwait(
      vscode.window.showInformationMessage(`Running workflow to search and replace in ${path}`),
    );
    await vscode.commands.executeCommand(USER_COMMANDS.DUO_AGENT_PLATFORM_SHOW_WEBVIEW, {
      goal: path,
      type: WorkflowType.SEARCH_AND_REPLACE,
    });
  }
};
