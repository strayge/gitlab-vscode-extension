import * as desktopPackageJson from '../../desktop.package.json';

describe('desktop menu contributions', () => {
  const viewItemContextMenu = desktopPackageJson.contributes.menus['view/item/context'];

  it('shows copy path for changed files and folders in the issues and merge requests view', () => {
    expect(viewItemContextMenu).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          command: 'gl.copyPathToClipboard',
          when: 'view =~ /issuesAndMrs/ && viewItem =~ /changed-file-item/',
        }),
        expect.objectContaining({
          command: 'gl.copyPathToClipboard',
          when: 'view =~ /issuesAndMrs/ && viewItem =~ /changed-folder-item/',
        }),
      ]),
    );
  });

  it('keeps MR web actions on MR items', () => {
    expect(viewItemContextMenu).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          command: 'gl.openInGitLab',
          when: 'viewItem =~ /mr-item-from-/ && !(viewItem =~ /changed-file-item/) && !(viewItem =~ /changed-folder-item/)',
        }),
        expect.objectContaining({
          command: 'gl.copyLinkToClipboard',
          when: 'viewItem =~ /mr-item-from-/ && !(viewItem =~ /changed-file-item/) && !(viewItem =~ /changed-folder-item/)',
        }),
      ]),
    );
  });
});
