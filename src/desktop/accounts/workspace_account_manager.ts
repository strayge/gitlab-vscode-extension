import vscode from 'vscode';
import { Account } from '../../common/platform/gitlab_account';
import { diffEmitter } from '../../common/code_suggestions/diff_emitter';
import { AccountService } from './account_service';

const SELECTED_ACCOUNT_KEY = 'workspaceSelectedAccountId';

export type WorkspaceAccountState =
  | { type: 'no-accounts' }
  | { type: 'single-account'; account: Account }
  | { type: 'account-selected'; account: Account; availableAccounts: Account[] }
  | { type: 'account-preselected'; account: Account; availableAccounts: Account[] }
  | { type: 'multiple-available-accounts'; availableAccounts: Account[] };

export class WorkspaceAccountManager {
  #accountService: AccountService;

  #workspaceState: vscode.Memento;

  #selectedAccount?: Account;

  #preselectedAccount?: Account;

  #diffEmitter = diffEmitter(new vscode.EventEmitter<WorkspaceAccountState>());

  #subscriptions: vscode.Disposable[] = [];

  onChange = this.#diffEmitter.event;

  constructor(workspaceState: vscode.Memento, accountService: AccountService) {
    this.#accountService = accountService;
    this.#workspaceState = workspaceState;
    this.#subscriptions.push(
      this.#accountService.onDidChange(() => {
        this.#refreshAccounts();
      }),
    );
    this.#refreshAccounts();
  }

  get state(): WorkspaceAccountState {
    const availableAccounts = this.#accountService.getAllAccounts();
    if (availableAccounts.length === 0) return { type: 'no-accounts' };
    if (availableAccounts.length === 1)
      return { type: 'single-account', account: availableAccounts[0] };
    if (this.#selectedAccount)
      return {
        type: 'account-selected',
        account: this.#selectedAccount,
        availableAccounts,
      };
    if (this.#preselectedAccount)
      return {
        type: 'account-preselected',
        account: this.#preselectedAccount,
        availableAccounts,
      };
    return { type: 'multiple-available-accounts', availableAccounts };
  }

  get activeAccount(): Account | undefined {
    return this.state.type === 'single-account' ||
      this.state.type === 'account-selected' ||
      this.state.type === 'account-preselected'
      ? this.state.account
      : undefined;
  }

  async preselectAccount(account: Account) {
    this.#preselectedAccount = account;
    this.#diffEmitter.fire(this.state);
  }

  /* The account can be undefined so that we can remove selection (mainly for testing) */
  async selectAccount(account: Account | undefined) {
    await this.#workspaceState.update(SELECTED_ACCOUNT_KEY, account?.id);
    this.#selectedAccount = account;
    this.#diffEmitter.fire(this.state);
  }

  #refreshAccounts() {
    this.#preselectedAccount = undefined;
    const accounts = this.#accountService.getAllAccounts();
    if (accounts.length < 2) {
      this.#selectedAccount = undefined;
    } else {
      const selectedAccountId = this.#workspaceState.get(SELECTED_ACCOUNT_KEY);
      const selectedAccount = accounts.find(a => a.id === selectedAccountId);
      // Clear selected account if it no longer exists
      if (!selectedAccount) {
        this.#selectedAccount = undefined;
      } else {
        this.#selectedAccount = selectedAccount;
      }
    }

    this.#diffEmitter.fire(this.state);
  }
}

let workspaceAccountManager: WorkspaceAccountManager;

export const initWorkspaceAccountManager = (ctx: vscode.ExtensionContext, as: AccountService) => {
  workspaceAccountManager = new WorkspaceAccountManager(ctx.workspaceState, as);
};

export const getWorkspaceAccountManager = () => {
  if (!workspaceAccountManager) throw new Error('WorkspaceAccountManager has not been initialized');
  return workspaceAccountManager;
};
