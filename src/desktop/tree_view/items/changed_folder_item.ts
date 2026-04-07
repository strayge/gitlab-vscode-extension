import { posix as path } from 'path';
import {
  ThemeIcon,
  TreeItem,
  TreeItemCheckboxState,
  TreeItemCollapsibleState,
  Uri,
} from 'vscode';
import { REVIEWED_QUERY_KEY } from '../../constants';
import { ChangedFileItem } from './changed_file_item';

export type FolderTreeItem = { path: string; item: ChangedFileItem };

const isFolderItem = (p: FolderTreeItem) => p.path.includes(path.sep);
const isFileItem = (p: FolderTreeItem) => !isFolderItem(p);
const getFolderName = (p: FolderTreeItem) => p.path.split(path.sep)[0];
const uniq = (p: string[]) => [...new Set(p)];
const isInFolder = (parentFolderName: string) => (p: FolderTreeItem) =>
  p.path.startsWith(`${parentFolderName}${path.sep}`);
const relativePath = (parentFolderName: string) => (p: FolderTreeItem) => ({
  ...p,
  path: p.path.substr(parentFolderName.length + 1),
});
const isRoot = (folderName: string) => folderName === '';
const createFolderId = (folderPath: string, allFilesInFolder: FolderTreeItem[]) => {
  const firstFile = allFilesInFolder[0]?.item;
  if (!firstFile) return `changed-folder:${folderPath}`;

  return `changed-folder:${firstFile.repositoryPath}:${firstFile.mr.project_id}:${firstFile.mr.id}:${folderPath}`;
};

export class ChangedFolderItem extends TreeItem {
  #children?: TreeItem[];

  #subfolderNames: string[];

  #subfolders: FolderTreeItem[];

  #files: FolderTreeItem[];

  #allFilesInFolder: FolderTreeItem[];

  #folderPath: string;

  readonly parentFolder?: ChangedFolderItem;

  readonly #isSyntheticRoot: boolean;

  constructor(
    folderName: string,
    allFilesInFolder: FolderTreeItem[],
    folderPath = '',
    parentFolder?: ChangedFolderItem,
  ) {
    super(folderName, TreeItemCollapsibleState.Expanded);
    this.#folderPath = folderPath;
    this.#isSyntheticRoot = folderName === '' && folderPath === '';
    this.parentFolder = parentFolder;
    this.id = createFolderId(folderPath, allFilesInFolder);
    this.iconPath = ThemeIcon.Folder;
    this.contextValue = 'changed-folder-item';
    this.#allFilesInFolder = allFilesInFolder;

    this.#files = allFilesInFolder.filter(isFileItem);
    this.#subfolders = allFilesInFolder.filter(isFolderItem);
    this.#subfolderNames = uniq(this.#subfolders.map(getFolderName));

    // concatenate folder names
    if (!isRoot(folderName) && this.#files.length === 0 && this.#subfolderNames.length === 1) {
      const subfolderName = this.#subfolderNames[0];
      // FIXME: this constructor return was introduced before the rule
      // eslint-disable-next-line no-constructor-return
      return new ChangedFolderItem(
        path.join(folderName, subfolderName),
        this.#subfolders.map(relativePath(subfolderName)),
        path.join(folderPath, subfolderName),
        parentFolder,
      );
    }

    this.resourceUri = Uri.file(folderPath);
    this.#allFilesInFolder.forEach(file => file.item.setParentFolder(this));
    this.refreshCheckboxState();
  }

  getChildren(): TreeItem[] {
    if (!this.#children) {
      this.#children = [
        ...this.#subfolderNames.map(
          name =>
            new ChangedFolderItem(
              name,
              this.#subfolders.filter(isInFolder(name)).map(relativePath(name)),
              path.join(this.#folderPath, name),
              this,
            ),
        ),
        ...this.#files.map(file => file.item),
      ];
    }

    return this.#children;
  }

  refreshCheckboxState() {
    const reviewed = this.#allFilesInFolder.every(
      file => file.item.checkboxState === TreeItemCheckboxState.Checked,
    )
      ? TreeItemCheckboxState.Checked
      : TreeItemCheckboxState.Unchecked;
    this.checkboxState = reviewed;
    const params = new URLSearchParams(this.resourceUri?.query ?? '');
    params.set(REVIEWED_QUERY_KEY, String(reviewed === TreeItemCheckboxState.Checked));
    this.resourceUri = this.resourceUri?.with({ query: params.toString() });
  }

  getDescendantFileItems(): ChangedFileItem[] {
    return this.#allFilesInFolder.map(file => file.item);
  }

  getParentFolders(): ChangedFolderItem[] {
    const parents: ChangedFolderItem[] = [];
    let current = this.parentFolder;
    while (current) {
      parents.push(current);
      current = current.parentFolder;
    }

    return parents;
  }

  get isSyntheticRoot(): boolean {
    return this.#isSyntheticRoot;
  }
}
