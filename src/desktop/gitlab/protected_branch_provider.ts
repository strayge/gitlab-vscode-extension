import * as vscode from 'vscode';
import { isEmpty } from 'lodash';
import { BranchProtection, BranchProtectionProvider } from '../api/git';
import { doNotAwait } from '../../common/utils/do_not_await';
import { extractUserId } from '../../common/platform/gitlab_account';
import { GITLAB_BRANCH_PROTECTION } from '../../common/utils/extension_configuration';
import { ProjectInRepository } from './new_project';
import { getGitLabService } from './get_gitlab_service';
import { getProtectedBranches } from './api/get_protected_branches';

export class ProtectedBranchProvider implements BranchProtectionProvider, vscode.Disposable {
  #uri: vscode.Uri;

  #project: ProjectInRepository;

  #rules?: RestProtectedBranch[];

  #configListener: vscode.Disposable;

  constructor(uri: vscode.Uri, project: ProjectInRepository) {
    this.#uri = uri;
    this.#project = project;
    this.#configListener = vscode.workspace.onDidChangeConfiguration(ev => {
      if (ev.affectsConfiguration(GITLAB_BRANCH_PROTECTION)) {
        this.#onDidChangeBranchProtectionEmitter.fire(this.#uri);
      }
    });
  }

  #onDidChangeBranchProtectionEmitter = new vscode.EventEmitter<vscode.Uri>();

  onDidChangeBranchProtection = this.#onDidChangeBranchProtectionEmitter.event;

  async #updateRules() {
    this.#rules = await getGitLabService(this.#project).fetchFromApi(
      getProtectedBranches(this.#project.project),
    );
    this.#onDidChangeBranchProtectionEmitter.fire(this.#uri);
  }

  provideBranchProtection(): BranchProtection[] {
    if (vscode.workspace.getConfiguration('gitlab').branchProtection === false) {
      return [];
    }

    if (this.#rules === undefined) {
      doNotAwait(this.#updateRules());
      return [];
    }

    const level = this.#project.project.accessLevel;
    const userId = extractUserId(this.#project.account.id);

    const include: string[] = [];
    const exclude: string[] = [];

    this.#rules.forEach(rule => {
      // A baseLevel of 0 indicates 'no one'.
      const baseLevel = rule.push_access_levels?.find(
        item => !item.deploy_key_id && !item.user_id,
      )?.access_level;
      const personalRule = rule.push_access_levels?.find(
        item => item.user_id?.toString() === userId,
      );

      const allowed = personalRule || (baseLevel && baseLevel <= level);

      if (allowed) {
        exclude.push(rule.name);
      } else {
        include.push(rule.name);
      }
    });

    if (isEmpty(include)) {
      return [];
    }

    const result = [
      {
        remote: this.#project.pointer.remote.name,
        rules: [{ include, exclude }],
      },
    ];

    return result;
  }

  dispose() {
    this.#onDidChangeBranchProtectionEmitter.dispose();
    this.#configListener.dispose();
  }
}
