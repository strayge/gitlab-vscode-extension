import { browser } from '@wdio/globals';

/**
 * Waits for the code suggestion gutter icon to switch from loading to enabled.
 * Used by verifyCodeSuggestion()
 *
 * @async
 * @returns {Promise<void>}
 */
const waitForDuoSuggestion = async () => {
  await browser.waitUntil(
    async () => {
      const item = await browser.$$('.glyph-margin-widgets .codicon');
      return item.length > 0;
    },
    {
      timeoutMsg: `Code suggestions loading icon did not appear.`,
    },
  );

  await browser.waitUntil(
    async () => {
      const item = await browser.$$('.glyph-margin-widgets .codicon');
      return item.length === 0;
    },
    {
      timeout: 10000,
      timeoutMsg: `Code suggestions did not finish`,
    },
  );
};

/**
 * Waits for a code suggestion to generate and contain expected text.
 *
 * @async
 * @param {Object} tab - The text editor window
 * @param {string} initialPrompt - The initial prompt text
 * @returns {Promise<void>}
 */
const verifyCodeSuggestion = async (tab, initialPrompt) => {
  await waitForDuoSuggestion();
  await browser.keys('Tab');

  const editorText = await tab.getText();
  const generatedCode = editorText.replace(/\s/g, '').replace(initialPrompt.replace(/\s/g, ''), '');

  await expect(generatedCode).not.toContain(initialPrompt);
  await expect(generatedCode.length).toBeGreaterThan(1, {
    message: `Could not find generated code for prompt ${initialPrompt}.`,
  });
};

export { verifyCodeSuggestion };
