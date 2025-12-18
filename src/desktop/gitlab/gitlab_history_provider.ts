import { Command } from 'vscode';
import type { Repository, SourceControlHistoryItemDetailsProvider } from '../api/git';
import { getProjectRepository } from './gitlab_project_repository';

class GitlabHistoryProvider implements SourceControlHistoryItemDetailsProvider {
  async provideHoverCommands(repository: Repository): Promise<Command[] | undefined> {
    const projectInRepository = getProjectRepository().getSelectedOrDefaultForRepository(
      repository.rootUri.fsPath,
    );

    const url = projectInRepository?.project.webUrl;
    if (!url) {
      return undefined;
    }

    return [
      {
        title: '$(gitlab-logo) Open in GitLab',
        tooltip: 'Open in GitLab',
        command: 'gl.openCommitInGitLab',
        arguments: [url],
      },
    ];
  }

  provideAvatar() {
    return undefined;
  }

  provideMessageLinks() {
    return undefined;
  }
}

export const gitlabHistoryProvider = new GitlabHistoryProvider();
