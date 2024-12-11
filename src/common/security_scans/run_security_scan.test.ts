import vscode from 'vscode';
import { BaseLanguageClient } from 'vscode-languageclient';
import {
  RemoteSecurityScanNotificationParam,
  RemoteSecurityScanNotificationType,
} from '@gitlab-org/gitlab-lsp';
import {
  getLocalFeatureFlagService,
  LocalFeatureFlagService,
} from '../feature_flags/local_feature_flag_service';
import { createFakePartial } from '../test_utils/create_fake_partial';
import {
  getSecurityScannerConfiguration,
  SecurityScannerConfiguration,
} from '../utils/extension_configuration';
import { runSecurityScan } from './run_security_scan';
import { securityScanEventBus } from './scan_event_bus';

jest.mock('../utils/extension_configuration');
jest.mock('../feature_flags/local_feature_flag_service');
jest.mock('./scan_event_bus');

describe('runSecurityScan command', () => {
  let showInformationMessage: jest.Mock;
  let client: BaseLanguageClient;
  let doRunSecurityScan: (source: RemoteSecurityScanNotificationParam['source']) => Promise<void>;
  beforeEach(async () => {
    client = createFakePartial<BaseLanguageClient>({
      sendNotification: jest.fn(),
      onNotification: jest.fn(),
    });
    doRunSecurityScan = source => runSecurityScan(client, source)();

    showInformationMessage = jest.fn(() => Promise.resolve());
    (vscode.window.showInformationMessage as jest.Mock).mockImplementation(showInformationMessage);
  });
  afterEach(() => {
    jest.resetAllMocks();
  });

  const mockConfigEnabled = (v: boolean) => {
    jest
      .mocked(getSecurityScannerConfiguration)
      .mockReturnValue(createFakePartial<SecurityScannerConfiguration>({ enabled: v }));
  };

  describe('when disabled', () => {
    it('with feature flag does nothing', async () => {
      jest
        .mocked(getLocalFeatureFlagService)
        .mockReturnValue(createFakePartial<LocalFeatureFlagService>({ isEnabled: () => false }));
      mockConfigEnabled(true);
      await doRunSecurityScan('command');
      expect(showInformationMessage).not.toHaveBeenCalled();
      expect(client.sendNotification).not.toHaveBeenCalled();
    });

    it('with configuration does nothing', async () => {
      jest
        .mocked(getLocalFeatureFlagService)
        .mockReturnValue(createFakePartial<LocalFeatureFlagService>({ isEnabled: () => true }));
      mockConfigEnabled(false);
      await doRunSecurityScan('command');
      expect(showInformationMessage).not.toHaveBeenCalled();
      expect(client.sendNotification).not.toHaveBeenCalled();
    });
  });
  describe('when enabled', () => {
    beforeEach(async () => {
      jest
        .mocked(getLocalFeatureFlagService)
        .mockReturnValue(createFakePartial<LocalFeatureFlagService>({ isEnabled: () => true }));
      mockConfigEnabled(true);
    });

    it('when there is no active editor shows a message', async () => {
      vscode.window.activeTextEditor = undefined;
      await doRunSecurityScan('command');
      expect(showInformationMessage).toHaveBeenCalledWith('GitLab Workflow: No open file.');
    });

    describe('when there is active editor', () => {
      const mockUri = vscode.Uri.file('file.txt');

      beforeEach(() => {
        vscode.window.activeTextEditor = createFakePartial<vscode.TextEditor>({
          document: createFakePartial<vscode.TextDocument>({
            uri: mockUri,
            languageId: 'text',
            version: 1,
            getText: jest.fn().mockReturnValue('content'),
          }),
        });
      });

      it('initiates security scan for active editor', async () => {
        await doRunSecurityScan('save');
        expect(client.sendNotification).toHaveBeenCalledWith(RemoteSecurityScanNotificationType, {
          documentUri: mockUri.toString(),
          source: 'save',
        });
        expect(securityScanEventBus.initiateScan).toHaveBeenCalledWith(mockUri.toString());
      });
    });
  });
});
