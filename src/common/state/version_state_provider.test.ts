import { VersionStateProvider, VersionDetails } from './version_state_provider';

describe('VersionStateProvider', () => {
  const workflowVersion = '3.4.5';
  let versionStateProvider: VersionStateProvider;

  beforeEach(() => {
    versionStateProvider = new VersionStateProvider(workflowVersion);
  });

  it('should construct the correct versionStateProvider', () => {
    const expectedState: VersionDetails = {
      vscodeAppName: 'test-app-name',
      vscodeVersion: 'vscode-test-version-0.0',
      extensionVersion: workflowVersion,
    };

    expect(versionStateProvider.state).toEqual(expectedState);
  });
});
