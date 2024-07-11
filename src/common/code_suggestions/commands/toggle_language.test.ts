import * as vscode from 'vscode';
import { toggleCodeSuggestionsForLanguage } from './toggle_language';
import {
  getAiAssistedCodeSuggestionsConfiguration,
  setAiAssistedCodeSuggestionsConfiguration,
  AiAssistedCodeSuggestionsConfiguration,
} from '../../utils/extension_configuration';
import { createFakePartial } from '../../test_utils/create_fake_partial';

jest.mock('../state_policy/disabled_for_session_policy');
jest.mock('../../utils/extension_configuration', () => ({
  getAiAssistedCodeSuggestionsConfiguration: jest.fn(() => ({ enabled: false })),
  setAiAssistedCodeSuggestionsConfiguration: jest.fn(),
}));

function setConfiguration(
  config: Pick<
    AiAssistedCodeSuggestionsConfiguration,
    'enabledSupportedLanguages' | 'additionalLanguages'
  >,
) {
  jest.mocked(getAiAssistedCodeSuggestionsConfiguration).mockReturnValue({
    enabled: true,
    enabledSupportedLanguages: {},
    additionalLanguages: [],
    ...config,
  });
}

function setActiveTextEditorLanguage(languageId: string | undefined) {
  vscode.window.activeTextEditor =
    languageId === undefined
      ? undefined
      : createFakePartial<vscode.TextEditor>({ document: { languageId } });
}

describe('toggle code suggestions for language command', () => {
  beforeEach(() => {
    setActiveTextEditorLanguage(undefined);
    setConfiguration({});
  });

  it('disables code suggestions for enabled supported language', async () => {
    setActiveTextEditorLanguage('java');
    setConfiguration({ enabledSupportedLanguages: { java: true } });

    await toggleCodeSuggestionsForLanguage();

    expect(setAiAssistedCodeSuggestionsConfiguration).toHaveBeenCalledWith({
      enabled: true,
      enabledSupportedLanguages: { java: false },
    });
  });

  it('enables code suggestions for disabled supported language', async () => {
    setActiveTextEditorLanguage('java');
    setConfiguration({ enabledSupportedLanguages: { java: false } });

    await toggleCodeSuggestionsForLanguage();

    expect(setAiAssistedCodeSuggestionsConfiguration).toHaveBeenCalledWith({
      enabled: true,
      enabledSupportedLanguages: { java: true },
    });
  });

  it('enables code suggestions for disabled unsupported language', async () => {
    setActiveTextEditorLanguage('foo');
    setConfiguration({ additionalLanguages: [] });

    await toggleCodeSuggestionsForLanguage();

    expect(setAiAssistedCodeSuggestionsConfiguration).toHaveBeenCalledWith({
      enabled: true,
      additionalLanguages: ['foo'],
    });
  });

  it('disables code suggestions for enabled unsupported language', async () => {
    setActiveTextEditorLanguage('foo');
    setConfiguration({ additionalLanguages: ['foo'] });

    await toggleCodeSuggestionsForLanguage();

    expect(setAiAssistedCodeSuggestionsConfiguration).toHaveBeenCalledWith({
      enabled: true,
      additionalLanguages: [],
    });
  });

  describe('invalid conditions', () => {
    it('gracefully handles no document', async () => {
      setActiveTextEditorLanguage(undefined);

      await expect(toggleCodeSuggestionsForLanguage()).resolves.toBe(undefined);

      expect(setAiAssistedCodeSuggestionsConfiguration).not.toHaveBeenCalled();
    });

    it.each([null, ['java']])(
      'gracefully handles invalid enabledSupportedLanguages value %p',
      async enabledSupportedLanguages => {
        setActiveTextEditorLanguage('java');
        setConfiguration({
          enabledSupportedLanguages,
        } as unknown as AiAssistedCodeSuggestionsConfiguration);

        await toggleCodeSuggestionsForLanguage();

        expect(setAiAssistedCodeSuggestionsConfiguration).not.toHaveBeenCalled();
        expect(vscode.window.showWarningMessage).toHaveBeenCalledWith(
          expect.stringMatching(/enabledSupportedLanguages.*invalid/),
        );
      },
    );

    it.each([null, 'html, css'])(
      'gracefully handles invalid additionalLanguages value %p',
      async additionalLanguages => {
        setActiveTextEditorLanguage('html');
        setConfiguration({
          additionalLanguages,
        } as unknown as AiAssistedCodeSuggestionsConfiguration);

        await toggleCodeSuggestionsForLanguage();

        expect(setAiAssistedCodeSuggestionsConfiguration).not.toHaveBeenCalled();
        expect(vscode.window.showWarningMessage).toHaveBeenCalledWith(
          expect.stringMatching(/additionalLanguages.*invalid/),
        );
      },
    );
  });
});
