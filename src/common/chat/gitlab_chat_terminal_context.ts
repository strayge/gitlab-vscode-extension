import { v4 as uuidv4 } from 'uuid';
import type { AIContextItem } from '@gitlab-org/gitlab-lsp';
import vscode from 'vscode';

export const CLIPBOARD_RESET_PLACEHOLDER =
  'GitLab VSCode Workflow extension has temporarily reset the clipboard to read terminal selection';

export interface TerminalAIContextItem extends AIContextItem {
  category: 'terminal';
}

export async function getSelectedTerminalContext(): Promise<TerminalAIContextItem | undefined> {
  const content = await tryGetTerminalSelection();
  if (!content) {
    return undefined;
  }

  const contentLines = content.split('\n');
  const title = contentLines.at(0) || 'Selected terminal output';
  const secondaryText = `${contentLines.length} line${contentLines.length === 1 ? '' : 's'} of terminal output`;

  return {
    id: uuidv4(),
    category: 'terminal',
    content,
    metadata: {
      enabled: true,
      subType: 'snippet',
      subTypeLabel: 'Selected terminal output',
      icon: 'terminal',
      title,
      secondaryText,
    },
  } satisfies TerminalAIContextItem;
}

/**
 * Attempts to get the currently selected text in the users terminal.
 *
 * There is currently no API for getting selected terminal text, so we use a workaround:
 * - Execute copy terminal selection, then read the value back from clipboard.
 * - If there is no selection, a warning message is displayed to the user (default VSCode behaviour).
 * There is an open issue to get terminal selection properly: https://github.com/microsoft/vscode/issues/188173
 */
async function tryGetTerminalSelection(): Promise<string | undefined> {
  const existingClipboardValue = await vscode.env.clipboard.readText();

  // Before applying our workaround copy/read, we first reset the clipboard to a known value. This lets us know if the
  // command `workbench.action.terminal.copySelection` actually got us a value, or we read some existing/unrelated  clipboard value.
  // We use a human-readable value in case the user has some clipboard manager which will persist/show all clipboard history.
  await vscode.env.clipboard.writeText(CLIPBOARD_RESET_PLACEHOLDER);

  await vscode.commands.executeCommand('workbench.action.terminal.copySelection');
  const result = await vscode.env.clipboard.readText();

  // We try to restore the users clipboard after using it for reading the terminal selection
  // This is best-effort, if the user has non-text content in their clipboard we cannot read/restore it.
  // See: https://github.com/microsoft/vscode/issues/77790
  await vscode.env.clipboard.writeText(existingClipboardValue || '');

  if (result && result !== CLIPBOARD_RESET_PLACEHOLDER) {
    return result;
  }

  return undefined;
}
