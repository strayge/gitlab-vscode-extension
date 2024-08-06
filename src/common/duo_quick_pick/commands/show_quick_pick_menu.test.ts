import vscode from 'vscode';
import { CodeSuggestionsStateManager } from '../../code_suggestions/code_suggestions_state_manager';
import { COMMAND_OPEN_GITLAB_CHAT } from '../../chat/commands/open_gitlab_chat';
import { COMMAND_TOGGLE_CODE_SUGGESTIONS } from '../../code_suggestions/commands/toggle';
import { COMMAND_TOGGLE_CODE_SUGGESTIONS_FOR_LANGUAGE } from '../../code_suggestions/commands/toggle_language';
import { createFakePartial } from '../../test_utils/create_fake_partial';
import { createFakeWorkspaceConfiguration } from '../../test_utils/vscode_fakes';
import * as utils from '../utils';
import { showDuoQuickPickMenu } from './show_quick_pick_menu';

describe('show duo quick pick menu command', () => {
  let mockStateManager: CodeSuggestionsStateManager;
  let mockQuickPick: vscode.QuickPick<vscode.QuickPickItem>;
  const duoChatLabel = '$(gitlab-duo-chat-enabled) GitLab Duo Chat: Enabled';

  const findItemByLabel = (label: string) => mockQuickPick.items.find(i => i.label === label);
  const selectItemByLabel = async (label: string) => {
    const item = findItemByLabel(label);
    if (!item) return;

    const selectionCallback = jest.mocked(mockQuickPick.onDidChangeSelection).mock.calls[0][0];
    await selectionCallback([item]);
  };

  const setupTest = (isDisabledByUser = false) => {
    mockStateManager = createFakePartial<CodeSuggestionsStateManager>({
      isDisabledByUser: jest.fn().mockReturnValue(isDisabledByUser),
    });

    mockQuickPick = createFakePartial<vscode.QuickPick<vscode.QuickPickItem>>({
      items: [],
      onDidChangeSelection: jest.fn(),
      onDidHide: jest.fn(),
      show: jest.fn(),
      hide: jest.fn(),
      dispose: jest.fn(),
    });

    jest.spyOn(utils, 'generateDuoChatStatusItem').mockReturnValue({ label: duoChatLabel });

    (vscode.window.createQuickPick as jest.Mock).mockReturnValue(mockQuickPick);
  };

  beforeEach(async () => {
    setupTest();
    await showDuoQuickPickMenu({ stateManager: mockStateManager });
  });

  afterEach(() => jest.clearAllMocks());

  describe('QuickPick items', () => {
    const separator = { label: '', kind: vscode.QuickPickItemKind.Separator };
    const items = [
      {
        label: '$(gitlab-code-suggestions-enabled) GitLab Duo Code Suggestions: Enabled',
        description: 'Code completion + generation',
      },
      { label: duoChatLabel },
      separator,
      { label: 'Disable Code Suggestions' },
      separator,
      { label: 'Duo Settings' },
      { label: 'Documentation' },
      { label: 'GitLab Forum', description: 'Help and feedback' },
    ];

    items.forEach(item => {
      it(`should contain an item with label: "${item.label}"`, () => {
        expect(mockQuickPick.items).toEqual(
          expect.arrayContaining([expect.objectContaining(item)]),
        );
      });
    });
  });

  it('should handle selection of the Code Suggestions status item', async () => {
    const mockActiveEditor = createFakePartial<vscode.TextEditor>({
      document: createFakePartial<vscode.TextDocument>({
        getText: jest.fn().mockReturnValue('editorText'),
      }),
    });

    vscode.window.activeTextEditor = mockActiveEditor;

    await selectItemByLabel(
      '$(gitlab-code-suggestions-enabled) GitLab Duo Code Suggestions: Enabled',
    );

    expect(vscode.window.showTextDocument).toHaveBeenCalledWith(mockActiveEditor.document);
    expect(mockQuickPick.hide).toHaveBeenCalled();
  });

  it('should show information message when GitLab Duo Chat is not enabled', async () => {
    await showDuoQuickPickMenu({ stateManager: mockStateManager });
    await selectItemByLabel(duoChatLabel);

    expect(vscode.window.showInformationMessage).toHaveBeenCalledWith(
      'GitLab Duo Chat is currently disabled.',
    );
    expect(vscode.commands.executeCommand).not.toHaveBeenCalledWith(COMMAND_OPEN_GITLAB_CHAT);
  });

  it('should handle selection of the GitLab Duo Chat status item', async () => {
    jest
      .mocked(vscode.workspace.getConfiguration)
      .mockReturnValue(createFakeWorkspaceConfiguration({ duoChat: { enabled: true } }));

    await showDuoQuickPickMenu({ stateManager: mockStateManager });
    await selectItemByLabel(duoChatLabel);

    expect(vscode.commands.executeCommand).toHaveBeenCalledWith(COMMAND_OPEN_GITLAB_CHAT);
    expect(mockQuickPick.hide).toHaveBeenCalled();
  });

  it('should handle selection of the Code Suggestions toggle item', async () => {
    await selectItemByLabel('Disable Code Suggestions');

    expect(vscode.commands.executeCommand).toHaveBeenCalledWith(COMMAND_TOGGLE_CODE_SUGGESTIONS);
    expect(mockQuickPick.hide).toHaveBeenCalled();
  });

  it('should handle selection of the Duo Settings item', async () => {
    await selectItemByLabel('Duo Settings');

    expect(vscode.commands.executeCommand).toHaveBeenCalledWith(
      'workbench.action.openSettings',
      '@ext:gitlab.gitlab-workflow',
    );

    expect(mockQuickPick.hide).toHaveBeenCalled();
  });

  it('should handle selection of the Documentation item', async () => {
    const documentationUrl = 'https://docs.gitlab.com/ee/user/gitlab_duo/';
    await selectItemByLabel('Documentation');

    expect(vscode.env.openExternal).toHaveBeenCalledWith(vscode.Uri.parse(documentationUrl));
  });

  it('should handle selection of the GitLab Forum item', async () => {
    const forumUrl = 'https://forum.gitlab.com/c/gitlab-duo/52';
    await selectItemByLabel('GitLab Forum');

    expect(vscode.env.openExternal).toHaveBeenCalledWith(vscode.Uri.parse(forumUrl));
  });

  it('should dispose QuickPick on hide', async () => {
    const hideCallback = (mockQuickPick.onDidHide as jest.Mock).mock.calls[0][0];
    hideCallback();

    expect(mockQuickPick.dispose).toHaveBeenCalled();
  });

  it('should show information message when code suggestions is disabled', async () => {
    setupTest(true);
    await showDuoQuickPickMenu({ stateManager: mockStateManager });

    const selectionCallback = (mockQuickPick.onDidChangeSelection as jest.Mock).mock.calls[0][0];
    await selectionCallback([mockQuickPick.items[0]]);

    expect(vscode.window.showInformationMessage).toHaveBeenCalledWith(
      'GitLab Duo Code Suggestions is currently disabled.',
    );
  });

  it('should show information message when no active editor', async () => {
    vscode.window.activeTextEditor = undefined;

    const selectionCallback = (mockQuickPick.onDidChangeSelection as jest.Mock).mock.calls[0][0];
    await selectionCallback([mockQuickPick.items[0]]);

    expect(vscode.window.showInformationMessage).toHaveBeenCalledWith(
      'No active editor. Open a file to use Duo Code Suggestions.',
    );
  });

  describe('code suggestions language toggle', () => {
    const toggleItemMock = { label: 'Enable Code Suggestions for javascript' };

    beforeEach(async () => {
      jest.spyOn(utils, 'generateCodeSuggestionsLangToggleItem').mockReturnValue(toggleItemMock);

      await showDuoQuickPickMenu({ stateManager: mockStateManager });
    });

    it('should add a language toggle at index 2 when CS are enabled globally', () => {
      expect(mockQuickPick.items[3]).toEqual(toggleItemMock);
    });

    it('should handle selection of the language toggle', async () => {
      const selectionCallback = jest.mocked(mockQuickPick.onDidChangeSelection).mock.calls[0][0];
      await selectionCallback([mockQuickPick.items[3]]);

      expect(vscode.commands.executeCommand).toHaveBeenCalledWith(
        COMMAND_TOGGLE_CODE_SUGGESTIONS_FOR_LANGUAGE,
      );
      expect(mockQuickPick.hide).toHaveBeenCalled();
    });

    it('should not add a language toggle at index 2 when item is not generated', async () => {
      jest.spyOn(utils, 'generateCodeSuggestionsLangToggleItem').mockReturnValue(undefined);
      await showDuoQuickPickMenu({ stateManager: mockStateManager });

      expect(mockQuickPick.items[2]).not.toEqual(toggleItemMock);
    });
  });
});
