import * as vscode from 'vscode';
import { OAuthAccount } from '../../common/platform/gitlab_account';
import { log } from '../../common/log';
import { TokenExchangeService } from '../gitlab/token_exchange_service';
import { AccountService } from './account_service';

export class TokenRefreshService implements vscode.Disposable {
  #accountService: AccountService;

  #tokenExchangeService: TokenExchangeService;

  #subscriptions: vscode.Disposable[] = [];

  #refreshDisposables = new Map<string, vscode.Disposable>();

  constructor(accountService: AccountService, tokenExchangeService: TokenExchangeService) {
    this.#accountService = accountService;
    this.#tokenExchangeService = tokenExchangeService;

    this.#subscriptions.push(this.#accountService.onDidChange(() => this.#handleAccountsChange()));

    this.#handleAccountsChange();
  }

  dispose(): void {
    this.#clearAllRefreshes();
    this.#subscriptions.forEach(d => d.dispose());
  }

  #clearAllRefreshes(): void {
    Array.from(this.#refreshDisposables.values()).forEach(disposable => disposable.dispose());
    this.#refreshDisposables.clear();
  }

  #handleAccountsChange() {
    this.#clearAllRefreshes();

    const oauthAccounts = this.#accountService
      .getAllAccounts()
      .filter((account): account is OAuthAccount => account.type === 'oauth');

    oauthAccounts.map(account => this.#scheduleTokenRefresh(account));
  }

  #scheduleTokenRefresh(account: OAuthAccount) {
    const msUntilExpiry = Math.max(account.expiresAtTimestampInSeconds * 1000 - Date.now(), 0);

    log.debug(
      `Scheduling token refresh for account ${account.id} in ${msUntilExpiry / 1000} seconds`,
    );

    const timeout = setTimeout(() => this.#refreshToken(account), msUntilExpiry);
    this.#refreshDisposables.set(account.id, new vscode.Disposable(() => clearTimeout(timeout)));
  }

  async #refreshToken(account: OAuthAccount) {
    try {
      await this.#tokenExchangeService.refreshIfNeeded(account.id);
    } catch (error) {
      // FIXME: implement exponential back off
      log.error('Failed to refresh token:', error);
    }
  }
}
