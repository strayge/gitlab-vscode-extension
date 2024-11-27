import * as vscode from 'vscode';
import { runDuoWorkflowCommand } from './commands';

jest.mock('../../common/security_scans/run_security_scan', () => ({ runSecurityScan: jest.fn() }));
jest.mock('vscode', () => ({
  window: {
    showInputBox: jest.fn(),
    showInformationMessage: jest.fn(),
  },
  commands: {
    executeCommand: jest.fn(),
  },
}));

describe('runDuoWorkflowCommand', () => {
  it('should prompt for workflow goal', async () => {
    await runDuoWorkflowCommand();
    expect(vscode.window.showInputBox).toHaveBeenCalledWith({
      prompt: 'Enter Workflow Goal',
      placeHolder: 'Type your workflow goal here...',
    });
  });

  it('should execute duo-workflow command with goal when input is provided', async () => {
    const mockGoal = 'Test workflow';
    (vscode.window.showInputBox as jest.Mock).mockResolvedValue(mockGoal);

    await runDuoWorkflowCommand();

    expect(vscode.commands.executeCommand).toHaveBeenCalledWith('gl.webview.duo-workflow.show', {
      goal: mockGoal,
    });
    expect(vscode.window.showInformationMessage).toHaveBeenCalledWith(
      'Running workflow for: Test workflow',
    );
  });

  it('should not execute duo-workflow command when input is cancelled', async () => {
    (vscode.window.showInputBox as jest.Mock).mockResolvedValue(undefined);

    await runDuoWorkflowCommand();

    expect(vscode.commands.executeCommand).not.toHaveBeenCalled();
    expect(vscode.window.showInformationMessage).not.toHaveBeenCalled();
  });

  it('should handle empty input', async () => {
    (vscode.window.showInputBox as jest.Mock).mockResolvedValue('');

    await runDuoWorkflowCommand();

    expect(vscode.commands.executeCommand).not.toHaveBeenCalled();
    expect(vscode.window.showInformationMessage).not.toHaveBeenCalled();
  });
});
