import * as vscode from 'vscode';
import * as uuid from 'uuid';
import {
  CLIPBOARD_RESET_PLACEHOLDER,
  getSelectedTerminalContext,
} from './gitlab_chat_terminal_context';

jest.mock('uuid');
jest.mock('vscode', () => ({
  env: {
    clipboard: {
      readText: jest.fn(),
      writeText: jest.fn(),
    },
  },
  commands: {
    executeCommand: jest.fn(),
  },
}));

describe('getSelectedTerminalContext', () => {
  beforeEach(() => {
    (uuid.v4 as jest.Mock).mockReturnValue('mocked-uuid');
  });

  describe('clipboard management', () => {
    beforeEach(() => {
      jest
        .mocked(vscode.env.clipboard.readText)
        .mockResolvedValueOnce('existing clipboard content')
        .mockResolvedValueOnce('selected terminal text');
    });

    it('executes the terminal copy selection command', async () => {
      await getSelectedTerminalContext();
      expect(vscode.commands.executeCommand).toHaveBeenCalledWith(
        'workbench.action.terminal.copySelection',
      );
    });

    it('restores original clipboard content after reading selection', async () => {
      await getSelectedTerminalContext();
      expect(vscode.env.clipboard.writeText).toHaveBeenCalledTimes(2);
      expect(jest.mocked(vscode.env.clipboard.writeText).mock.calls.at(1)).toEqual([
        'existing clipboard content',
      ]);
    });
  });

  describe('when the terminal has a selection', () => {
    describe('with a single line of text', () => {
      beforeEach(() => {
        jest
          .mocked(vscode.env.clipboard.readText)
          .mockResolvedValueOnce('existing clipboard content')
          .mockResolvedValueOnce('single line');
      });

      it('returns a context item with the selected text', async () => {
        const result = await getSelectedTerminalContext();
        expect(result?.content).toEqual('single line');
      });

      it('uses the line as the title', async () => {
        const result = await getSelectedTerminalContext();
        expect(result?.metadata.title).toBe('single line');
      });

      it('formats secondaryText with singular line count', async () => {
        const result = await getSelectedTerminalContext();
        expect(result?.metadata.secondaryText).toBe('1 line of terminal output');
      });
    });

    describe('with multiple lines of text', () => {
      beforeEach(() => {
        jest
          .mocked(vscode.env.clipboard.readText)
          .mockResolvedValueOnce('existing clipboard content')
          .mockResolvedValueOnce('first line\nsecond line\nthird line');
      });

      it('returns a context item with all selected text', async () => {
        const result = await getSelectedTerminalContext();
        expect(result?.content).toEqual('first line\nsecond line\nthird line');
      });

      it('uses the first line as the title', async () => {
        const result = await getSelectedTerminalContext();
        expect(result?.metadata.title).toBe('first line');
      });

      it('formats secondaryText with plural line count', async () => {
        const result = await getSelectedTerminalContext();
        expect(result?.metadata.secondaryText).toBe('3 lines of terminal output');
      });
    });

    describe('when the first line of text is empty', () => {
      beforeEach(() => {
        jest
          .mocked(vscode.env.clipboard.readText)
          .mockResolvedValueOnce('existing clipboard content')
          .mockResolvedValueOnce('\nsecond line\nthird line');
      });

      it('uses a default value for the title', async () => {
        const result = await getSelectedTerminalContext();
        expect(result?.metadata.title).toBe('Selected terminal output');
      });
    });

    describe('context item structure', () => {
      beforeEach(() => {
        jest
          .mocked(vscode.env.clipboard.readText)
          .mockResolvedValueOnce('existing clipboard content')
          .mockResolvedValueOnce('sample text');
      });

      it('creates an AIContextItem with expected static properties', async () => {
        const result = await getSelectedTerminalContext();

        expect(result).toMatchObject({
          id: 'mocked-uuid',
          category: 'terminal',
          metadata: {
            enabled: true,
            subType: 'snippet',
            subTypeLabel: 'Selected terminal output',
            icon: 'terminal',
          },
        });
      });
    });
  });

  describe('when the terminal has no selection', () => {
    describe('when the clipboard is empty after copy command', () => {
      beforeEach(() => {
        jest
          .mocked(vscode.env.clipboard.readText)
          .mockResolvedValueOnce('existing clipboard content')
          .mockResolvedValueOnce('');
      });

      it('returns undefined', async () => {
        const result = await getSelectedTerminalContext();
        expect(result).toBeUndefined();
      });

      it('still restores the original clipboard content', async () => {
        await getSelectedTerminalContext();
        expect(vscode.env.clipboard.writeText).toHaveBeenCalledTimes(2);
        expect(jest.mocked(vscode.env.clipboard.writeText).mock.calls.at(1)).toEqual([
          'existing clipboard content',
        ]);
      });
    });

    describe('when the clipboard contains the reset placeholder after copy command', () => {
      beforeEach(() => {
        jest
          .mocked(vscode.env.clipboard.readText)
          .mockResolvedValueOnce('existing clipboard content')
          .mockResolvedValueOnce(CLIPBOARD_RESET_PLACEHOLDER);
      });

      it('returns undefined', async () => {
        const result = await getSelectedTerminalContext();
        expect(result).toBeUndefined();
      });

      it('still restores the original clipboard content', async () => {
        await getSelectedTerminalContext();
        expect(vscode.env.clipboard.writeText).toHaveBeenCalledTimes(2);
        expect(jest.mocked(vscode.env.clipboard.writeText).mock.calls.at(1)).toEqual([
          'existing clipboard content',
        ]);
      });
    });
  });
});
