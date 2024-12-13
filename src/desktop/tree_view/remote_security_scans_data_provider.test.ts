import * as vscode from 'vscode';
import { SecurityScanClientResponse } from '@gitlab-org/gitlab-lsp';
import { securityScanEventBus } from '../../common/security_scans/scan_event_bus';
import { RemoteSecurityScansDataProvider } from './remote_security_scans_data_provider';
import { FileScanResultItem } from './items/filescan_result_item';
import { FileScanVulnerabilityItem } from './items/filescan_vuln_item';
import { FileScanStatusItem } from './items/filescan_status_item';
import { ItemModel } from './items/item_model';

jest.mock('vscode');
jest.useFakeTimers();

describe('RemoteSecurityScansDataProvider', () => {
  let scanDataprovider: RemoteSecurityScansDataProvider;
  let scanEventBus: typeof securityScanEventBus;

  beforeEach(() => {
    scanDataprovider = new RemoteSecurityScansDataProvider();
    scanEventBus = securityScanEventBus;
  });

  describe('Scan completed', () => {
    it('show status item on start', async () => {
      await scanDataprovider.refresh();
      const children = await scanDataprovider.getChildren(undefined);
      expect(children.length).toBe(1); // Initially only status item
      expect(children[0]).toBeInstanceOf(FileScanStatusItem);
    });

    it('scan initiated', async () => {
      scanEventBus.initiateScan('./test.js');
      const children = await scanDataprovider.getChildren(undefined);
      expect(children.length).toBe(1);
      const statusItem = children[0];
      expect(statusItem).toBeInstanceOf(FileScanStatusItem);
      expect((statusItem as FileScanStatusItem).label).toBe('Scanning');
      expect((statusItem as FileScanStatusItem).iconPath).toStrictEqual(
        new vscode.ThemeIcon('loading~spin'),
      );
      expect((statusItem as FileScanStatusItem).description).toBe('test.js');
    });

    it('multiple scan initiated', async () => {
      scanEventBus.initiateScan('./test.js');
      scanEventBus.initiateScan('./test2.js');
      const children = await scanDataprovider.getChildren(undefined);
      expect(children.length).toBe(1);
      const statusItem = children[0];
      expect(statusItem).toBeInstanceOf(FileScanStatusItem);
      expect((statusItem as FileScanStatusItem).label).toBe('Scanning');
      expect((statusItem as FileScanStatusItem).iconPath).toStrictEqual(
        new vscode.ThemeIcon('loading~spin'),
      );
      expect((statusItem as FileScanStatusItem).description).toBe('test.js, test2.js');
    });

    it('scan completed with vulnerabilities', async () => {
      const mockResult: SecurityScanClientResponse = {
        filePath: './test.js',
        status: 200,
        results: [
          {
            description: 'Vulnerability description',
            severity: 'High',
            name: 'Vulnerability name',
            location: {
              start_line: 1,
              end_line: 1,
              start_column: 1,
              end_column: 1,
            },
          },
        ],
        timestamp: 1731552844336,
      };
      scanEventBus.updateScanResults(mockResult);
      const children = await scanDataprovider.getChildren(undefined);
      expect(children.length).toBe(2);
      const statusItem = children[0];
      const resultItem = children[1];

      expect(statusItem).toBeInstanceOf(FileScanStatusItem);
      expect(resultItem).toBeInstanceOf(FileScanResultItem);
      const resultItemChildren = await scanDataprovider.getChildren(resultItem as ItemModel);
      expect((statusItem as FileScanStatusItem).label).toBe('Last scan');
      expect((statusItem as FileScanStatusItem).iconPath).toStrictEqual(
        new vscode.ThemeIcon('check'),
      );
      expect((statusItem as FileScanStatusItem).description).toBe('test.js');
      expect((resultItem as FileScanResultItem).label).toBe('test.js');
      const vulnitem = resultItemChildren[0];
      expect(vulnitem).toBeInstanceOf(FileScanVulnerabilityItem);
      expect((vulnitem as FileScanVulnerabilityItem).label).toBe(
        '[High] Vulnerability description',
      );
    });
  });

  describe('Scan failed', () => {
    const errorResult: SecurityScanClientResponse = {
      filePath: './test.js',
      status: 500,
      error: 'unknown error',
      timestamp: 1731552844336,
    };
    it('show error status', async () => {
      scanEventBus.updateScanResults(errorResult);
      const children = await scanDataprovider.getChildren(undefined);
      const statusItem = children[0];
      expect((statusItem as FileScanStatusItem).iconPath).toStrictEqual(
        new vscode.ThemeIcon('error'),
      );
    });

    it('show latest error message', async () => {
      scanEventBus.updateScanResults(errorResult);
      const children = await scanDataprovider.getChildren(undefined);
      const statusItem = children[0] as FileScanStatusItem;
      expect(statusItem.iconPath).toStrictEqual(new vscode.ThemeIcon('error'));
      // checking command argument is updated to the latest error
      expect(statusItem.command?.arguments?.[0]).toEqual(
        `GitLab Remote Scan (SAST): ${errorResult.error}`,
      );
    });
  });
});
