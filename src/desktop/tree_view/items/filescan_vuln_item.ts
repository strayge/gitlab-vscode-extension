import { TreeItem } from 'vscode';

export class FileScanVulnerabilityItem extends TreeItem {
  severity: string;

  constructor(severity: string, description: string) {
    super(`[${severity}] ${description}`);
    this.severity = severity;
  }
}
