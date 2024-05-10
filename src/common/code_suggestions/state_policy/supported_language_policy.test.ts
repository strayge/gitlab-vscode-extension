import * as vscode from 'vscode';
import { createFakePartial } from '../../test_utils/create_fake_partial';
import { SupportedLanguagePolicy, UNSUPPORTED_LANGUAGE } from './supported_language_policy';
import { createActiveTextEditorChangeTrigger } from '../../test_utils/vscode_fakes';
import { AI_ASSISTED_CODE_SUGGESTIONS_LANGUAGES } from '../constants';
import {
  AiAssistedCodeSuggestionsConfiguration,
  getAiAssistedCodeSuggestionsConfiguration,
} from '../../utils/extension_configuration';

jest.mock('../../utils/extension_configuration');

describe('SupportedLanguagePolicy', () => {
  let policy: SupportedLanguagePolicy;
  const triggerActiveTextEditorChange = createActiveTextEditorChangeTrigger();

  beforeEach(() => {
    policy = new SupportedLanguagePolicy();
  });

  it('has UNSUPPORTED_LANGUAGE state', () => {
    expect(policy.state).toBe(UNSUPPORTED_LANGUAGE);
  });

  it('is not engaged when language is supported', async () => {
    AI_ASSISTED_CODE_SUGGESTIONS_LANGUAGES.forEach(async languageId => {
      await triggerActiveTextEditorChange(
        createFakePartial<vscode.TextEditor>({ document: { languageId } }),
      );

      expect(policy.engaged).toBe(false);
    });
  });

  it('is engaged when language is NOT supported', async () => {
    ['html', 'markdown', 'css'].forEach(async languageId => {
      await triggerActiveTextEditorChange(
        createFakePartial<vscode.TextEditor>({ document: { languageId } }),
      );

      expect(policy.engaged).toBe(true);
    });
  });

  describe('With user-extended list of supported languages', () => {
    let onDidChangeConfigurationListener: (e: vscode.ConfigurationChangeEvent) => any;

    const userLanguages = ['html', 'css', 'markdown'];

    beforeEach(() => {
      jest.mocked(vscode.workspace.onDidChangeConfiguration).mockImplementationOnce(listener => {
        onDidChangeConfigurationListener = listener;
        return {
          dispose: () => {},
        };
      });

      const aiCSConfig = createFakePartial<AiAssistedCodeSuggestionsConfiguration>({
        languages: userLanguages.join(','),
      });

      jest.mocked(getAiAssistedCodeSuggestionsConfiguration).mockReturnValue(aiCSConfig);

      policy = new SupportedLanguagePolicy();
    });

    it('is NOT engaged when language is not in the allow list, but was added as supported by the user ', () => {
      onDidChangeConfigurationListener({ affectsConfiguration: () => true });

      userLanguages.forEach(async languageId => {
        await triggerActiveTextEditorChange(
          createFakePartial<vscode.TextEditor>({ document: { languageId } }),
        );

        expect(policy.engaged).toBe(false);
      });
    });
  });

  it('fires `onEngagedChange` event when the engaged changes', async () => {
    const listener = jest.fn();
    policy.onEngagedChange(listener);

    expect(listener).not.toHaveBeenCalled();

    await triggerActiveTextEditorChange(
      createFakePartial<vscode.TextEditor>({ document: { languageId: 'javascript' } }),
    );

    expect(listener).toHaveBeenCalledWith(false);

    await triggerActiveTextEditorChange(
      createFakePartial<vscode.TextEditor>({ document: { languageId: 'json' } }),
    );

    expect(listener).toHaveBeenCalledWith(true);
  });
});
