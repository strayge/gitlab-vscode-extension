import vscode from 'vscode';
import {
  FeatureFlag,
  getLocalFeatureFlagService,
} from '../../feature_flags/local_feature_flag_service';
import {
  COMMAND_SHOW_AND_SEND_QUICK_CHAT_WITH_CONTEXT,
  QUICK_CHAT_OPEN_TRIGGER,
} from '../constants';
import type { QuickChatOpenOptions } from '../quick_chat';

const CODE_ACTION_LABEL = 'Fix with GitLab Duo';

export class FixWithDuoQuickChatActionProvider implements vscode.CodeActionProvider {
  static readonly providedCodeActionKinds = [vscode.CodeActionKind.QuickFix];

  provideCodeActions(
    document: vscode.TextDocument,
    diagnosticsRange: vscode.Range | vscode.Selection,
    context: vscode.CodeActionContext,
  ): vscode.ProviderResult<vscode.CodeAction[]> {
    const featureFlagEnabled = getLocalFeatureFlagService().isEnabled(
      FeatureFlag.FixWithDuoQuickChatCodeActions,
    );
    if (!featureFlagEnabled) {
      return [];
    }

    const editor = vscode.window.activeTextEditor;
    if (!editor || !context.diagnostics.length) {
      return [];
    }

    const actions: vscode.CodeAction[] = [];
    const diagnostics = [...context.diagnostics];

    if (diagnostics.length) {
      const quickFixAction = getQuickFixAction(
        diagnostics,
        document,
        diagnosticsRange,
        editor.selection,
      );
      actions.push(quickFixAction);
    } else {
      // TODO: add non-diagnostics "Source" code action
      // https://gitlab.com/gitlab-org/gitlab-vscode-extension/-/issues/1863
    }

    return actions;
  }
}

function getQuickFixAction(
  diagnostics: vscode.Diagnostic[],
  document: vscode.TextDocument,
  diagnosticsRange: vscode.Range,
  selectionRange: vscode.Selection,
): vscode.CodeAction {
  const quickChatOpenOptions: QuickChatOpenOptions = {
    trigger: QUICK_CHAT_OPEN_TRIGGER.SHORTCUT,
    document,
    range: getCodeActionRange(diagnosticsRange, selectionRange, document),
    message: getFixMessage(diagnostics),
  };

  const quickFixAction = new vscode.CodeAction(CODE_ACTION_LABEL, vscode.CodeActionKind.QuickFix);
  quickFixAction.command = {
    command: COMMAND_SHOW_AND_SEND_QUICK_CHAT_WITH_CONTEXT,
    title: CODE_ACTION_LABEL,
    arguments: [quickChatOpenOptions],
  };
  quickFixAction.diagnostics = [...diagnostics];

  return quickFixAction;
}

/**
 * Gets the appropriate range for a code action, prioritizing user selection.
 * If the user has an active selection, use that range.
 * Otherwise, use the provided range (which encompasses the diagnostics).
 * Expands to full line if the range is a single point.
 */
function getCodeActionRange(
  diagnosticsRange: vscode.Range,
  editorSelection: vscode.Selection,
  document: vscode.TextDocument,
): vscode.Range {
  if (!editorSelection.isEmpty) {
    return editorSelection;
  }

  if (diagnosticsRange.start.isEqual(diagnosticsRange.end)) {
    // Sometimes, diagnostics range is a single position/character where the error occurs, so start/end position will be equal.
    // This results in a zero-width Range, so no code would be captured, and we must send code with the `/fix` command.
    // So in this case we expand the range to include the full line of code, so that /fix has some content to work with.
    const lineNumber = diagnosticsRange.start.line;
    return document.lineAt(lineNumber).range;
  }

  return diagnosticsRange;
}

/**
 * Formats a `/fix` message for Duo Chat which handles different numbers of diagnostic errors
 * This message format matches what the GitLab Jetbrains plugin sends from their equivalent code action
 */
function getFixMessage(diagnostics: vscode.Diagnostic[]): string {
  if (!diagnostics.length) {
    return `/fix`;
  }

  const formatDiagnostic = (diagnostic: vscode.Diagnostic) =>
    `\`${diagnostic.message}\` on line ${diagnostic.range.start.line + 1}`;
  if (diagnostics.length === 1) {
    return `/fix ${formatDiagnostic(diagnostics[0])}`;
  }

  return `/fix multiple issues: \n\n${diagnostics.map(formatDiagnostic).join('\n')}`;
}
