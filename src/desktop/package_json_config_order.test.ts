import * as packageJson from '../../package.json';
import * as desktopPackageJson from '../../desktop.package.json';

type ConfigSchema = Record<string, { order?: number }>;

const getConfigProperties = (config: ConfigSchema): { name: string; order?: number }[] =>
  Object.entries(config).map(e => ({ name: e[0], order: e[1].order }));

describe('config properties', () => {
  it('match defined order', () => {
    const properties = [
      ...getConfigProperties(packageJson.contributes.configuration.properties as ConfigSchema),
      ...getConfigProperties(
        desktopPackageJson.contributes.configuration.properties as ConfigSchema,
      ),
    ];

    properties.sort(
      (a, b) => (a.order ?? Number.POSITIVE_INFINITY) - (b.order ?? Number.POSITIVE_INFINITY),
    );

    const expectedFirstProperties = [
      'gitlab.duoCodeSuggestions.enabled',
      'gitlab.duoChat.enabled',
      'gitlab.duoCodeSuggestions.enabledSupportedLanguages',
      'gitlab.duoCodeSuggestions.additionalLanguages',
      'gitlab.duo.enabledWithoutGitlabProject',
      'gitlab.duoCodeSuggestions.preferredAccount',
      'gitlab.keybindingHints.enabled',
      'gitlab.duoCodeSuggestions.openTabsContext',
      'gitlab.ca',
      'gitlab.cert',
      'gitlab.certKey',
      'gitlab.debug',
    ];

    // the remaining properties are sorted alphabetically
    const actualFirstProperties = properties
      .map(p => p.name)
      .slice(0, expectedFirstProperties.length);

    expect(actualFirstProperties).toEqual(expectedFirstProperties);
  });
});
