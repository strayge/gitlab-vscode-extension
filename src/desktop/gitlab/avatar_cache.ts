import { createHash } from 'crypto';
import { promises as fs } from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import fetchLogged from '../../common/fetch_logged';
import { log } from '../../common/log';

const SOFT_REFRESH_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const STALE_CLEANUP_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_CACHED_AVATARS = 1000;

const getErrorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const CONTENT_TYPE_EXTENSION_MAP: Record<string, string> = {
  'image/avif': '.avif',
  'image/bmp': '.bmp',
  'image/gif': '.gif',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/svg+xml': '.svg',
  'image/webp': '.webp',
  'image/x-icon': '.ico',
};

interface CachedAvatarFile {
  path: string;
  mtimeMs: number;
}

export class AvatarCacheService {
  #cacheDirectoryUri?: vscode.Uri;

  #inFlightRequests = new Map<string, Promise<vscode.Uri | undefined>>();

  #cleanupPromise?: Promise<void>;

  init(context: vscode.ExtensionContext): void {
    this.#cacheDirectoryUri = vscode.Uri.joinPath(context.globalStorageUri, 'avatars');
  }

  clearInMemoryCache(): void {
    this.#inFlightRequests.clear();
  }

  async getAvatarUri(avatarUrl: string): Promise<vscode.Uri | undefined> {
    const normalizedUrl = this.#normalizeAvatarUrl(avatarUrl);
    if (!normalizedUrl) return undefined;

    const cachedRequest = this.#inFlightRequests.get(normalizedUrl);
    if (cachedRequest) return cachedRequest;

    const request = this.#getAvatarUriInternal(normalizedUrl).finally(() => {
      this.#inFlightRequests.delete(normalizedUrl);
    });

    this.#inFlightRequests.set(normalizedUrl, request);
    return request;
  }

  async #getAvatarUriInternal(normalizedUrl: string): Promise<vscode.Uri | undefined> {
    const cacheDirectory = this.#getCacheDirectoryPath();
    if (!cacheDirectory) return undefined;

    await fs.mkdir(cacheDirectory, { recursive: true });
    this.#scheduleCleanup();

    return this.#readOrDownloadAvatar(normalizedUrl);
  }

  #getCacheDirectoryPath(): string | undefined {
    if (!this.#cacheDirectoryUri) {
      log.warn('MR avatar cache used before initialization');
      return undefined;
    }

    return this.#cacheDirectoryUri.fsPath;
  }

  #scheduleCleanup(): void {
    if (this.#cleanupPromise) return;

    this.#cleanupPromise = this.#cleanupIfNeeded().catch(error => {
      log.warn(`MR avatar cache cleanup failed: ${getErrorMessage(error)}`);
    });
  }

  async #readOrDownloadAvatar(
    normalizedUrl: string,
    hasRetriedCorruptFile = false,
  ): Promise<vscode.Uri | undefined> {
    const existingFile = await this.#findCachedAvatarFile(normalizedUrl);

    if (existingFile) {
      try {
        const stat = await fs.stat(existingFile);
        if (this.#isStale(stat.mtimeMs)) {
          log.info(`MR avatar cache stale refresh: ${normalizedUrl}`);
          return await this.#downloadAvatar(normalizedUrl, existingFile);
        }

        log.info(`MR avatar cache hit: ${normalizedUrl} -> ${existingFile}`);
        void this.#touchLastUsed(existingFile);
        return vscode.Uri.file(existingFile);
      } catch (error) {
        if (!hasRetriedCorruptFile) {
          await this.#deleteFileIfExists(existingFile);
          return this.#readOrDownloadAvatar(normalizedUrl, true);
        }

        log.warn(
          `MR avatar cache stat failed for ${normalizedUrl}: ${getErrorMessage(error)}`,
        );
        return undefined;
      }
    }

    log.info(`MR avatar cache miss: ${normalizedUrl}`);
    return this.#downloadAvatar(normalizedUrl);
  }

  async #downloadAvatar(
    normalizedUrl: string,
    existingFile?: string,
  ): Promise<vscode.Uri | undefined> {
    const cacheDirectory = this.#getCacheDirectoryPath();
    if (!cacheDirectory) return undefined;

    try {
      const response = await fetchLogged(normalizedUrl);
      if (!response.ok) {
        log.warn(`MR avatar cache download failed: ${normalizedUrl} returned HTTP ${response.status}`);
        return undefined;
      }

      const extension = this.#getFileExtension(normalizedUrl, response.headers.get('content-type'));
      const filePath = path.join(cacheDirectory, `${this.#getUrlHash(normalizedUrl)}${extension}`);
      const body = new Uint8Array(await response.arrayBuffer());

      await fs.writeFile(filePath, body);
      await this.#touchLastUsed(filePath);
      await this.#deleteDuplicateCacheFiles(normalizedUrl, filePath, existingFile);
      await this.#enforceMaxAvatarCount(filePath);

      log.info(`MR avatar cache download success: ${normalizedUrl} -> ${filePath}`);
      return vscode.Uri.file(filePath);
    } catch (error) {
      log.warn(`MR avatar cache download failed: ${normalizedUrl}: ${getErrorMessage(error)}`);
      return undefined;
    }
  }

  async #findCachedAvatarFile(normalizedUrl: string): Promise<string | undefined> {
    const cacheDirectory = this.#getCacheDirectoryPath();
    if (!cacheDirectory) return undefined;

    const filePrefix = `${this.#getUrlHash(normalizedUrl)}.`;
    const entries = await fs.readdir(cacheDirectory, { withFileTypes: true });
    const matches = entries
      .filter(entry => entry.isFile() && entry.name.startsWith(filePrefix))
      .map(entry => path.join(cacheDirectory, entry.name));

    return matches[0];
  }

  async #deleteDuplicateCacheFiles(
    normalizedUrl: string,
    filePath: string,
    existingFile?: string,
  ): Promise<void> {
    const cacheDirectory = this.#getCacheDirectoryPath();
    if (!cacheDirectory) return;

    const filePrefix = `${this.#getUrlHash(normalizedUrl)}.`;
    const entries = await fs.readdir(cacheDirectory, { withFileTypes: true });
    const filesToDelete = entries
      .filter(entry => entry.isFile() && entry.name.startsWith(filePrefix))
      .map(entry => path.join(cacheDirectory, entry.name))
      .filter(candidate => candidate !== filePath);

    if (existingFile && existingFile !== filePath) filesToDelete.push(existingFile);

    await Promise.all([...new Set(filesToDelete)].map(candidate => this.#deleteFileIfExists(candidate)));
  }

  async #touchLastUsed(filePath: string): Promise<void> {
    const now = new Date();
    try {
      await fs.utimes(filePath, now, now);
    } catch (error) {
      log.warn(`MR avatar cache touch failed for ${filePath}: ${getErrorMessage(error)}`);
    }
  }

  async #cleanupIfNeeded(): Promise<void> {
    const cacheDirectory = this.#getCacheDirectoryPath();
    if (!cacheDirectory) return;

    log.info('MR avatar cache cleanup start');

    const entries = await fs.readdir(cacheDirectory, { withFileTypes: true });
    const now = Date.now();
    const freshFiles: CachedAvatarFile[] = [];
    let staleFilesRemoved = 0;

    await Promise.all(
      entries.map(async entry => {
        if (!entry.isFile()) return;

        const filePath = path.join(cacheDirectory, entry.name);
        const stat = await fs.stat(filePath);
        if (now - stat.mtimeMs >= STALE_CLEANUP_AGE_MS) {
          await this.#deleteFileIfExists(filePath);
          staleFilesRemoved += 1;
          return;
        }

        freshFiles.push({ path: filePath, mtimeMs: stat.mtimeMs });
      }),
    );

    if (staleFilesRemoved > 0) {
      log.info(`MR avatar cache cleanup removed ${staleFilesRemoved} stale files`);
    }

    await this.#enforceMaxAvatarCount();

    log.info('MR avatar cache cleanup end');
  }

  async #enforceMaxAvatarCount(preferredFilePath?: string): Promise<void> {
    const cacheDirectory = this.#getCacheDirectoryPath();
    if (!cacheDirectory) return;

    const entries = await fs.readdir(cacheDirectory, { withFileTypes: true });
    const files = await Promise.all(
      entries
        .filter(entry => entry.isFile())
        .map(async entry => {
          const filePath = path.join(cacheDirectory, entry.name);
          const stat = await fs.stat(filePath);
          return { path: filePath, mtimeMs: stat.mtimeMs };
        }),
    );

    if (files.length <= MAX_CACHED_AVATARS) return;

    const sortedFiles = files.sort((left, right) => left.mtimeMs - right.mtimeMs);
    const pruneCount = files.length - MAX_CACHED_AVATARS;
    const filesToPrune = sortedFiles.filter(file => file.path !== preferredFilePath).slice(0, pruneCount);

    if (filesToPrune.length < pruneCount) {
      const remainingCount = pruneCount - filesToPrune.length;
      filesToPrune.push(...sortedFiles.filter(file => file.path === preferredFilePath).slice(0, remainingCount));
    }

    await Promise.all(filesToPrune.map(file => this.#deleteFileIfExists(file.path)));
    log.info(`MR avatar cache pruned ${filesToPrune.length} files to enforce ${MAX_CACHED_AVATARS}-avatar cap`);
  }

  #isStale(mtimeMs: number): boolean {
    return Date.now() - mtimeMs >= SOFT_REFRESH_AGE_MS;
  }

  #normalizeAvatarUrl(avatarUrl: string): string | undefined {
    try {
      return new URL(avatarUrl).toString();
    } catch {
      log.warn(`MR avatar cache received invalid URL: ${avatarUrl}`);
      return undefined;
    }
  }

  #getUrlHash(normalizedUrl: string): string {
    return createHash('sha256').update(normalizedUrl).digest('hex');
  }

  #getFileExtension(normalizedUrl: string, contentType: string | null): string {
    const normalizedContentType = contentType?.split(';')[0]?.trim().toLowerCase();
    if (normalizedContentType && CONTENT_TYPE_EXTENSION_MAP[normalizedContentType]) {
      return CONTENT_TYPE_EXTENSION_MAP[normalizedContentType];
    }

    try {
      const pathnameExtension = path.extname(new URL(normalizedUrl).pathname).toLowerCase();
      if (/^\.[a-z0-9]+$/.test(pathnameExtension)) return pathnameExtension;
    } catch {
      // ignore invalid pathname parsing, fallback below
    }

    return '.img';
  }

  async #deleteFileIfExists(filePath: string): Promise<void> {
    try {
      await fs.unlink(filePath);
    } catch (error) {
      const nodeError = error as NodeJS.ErrnoException;
      if (nodeError.code !== 'ENOENT') throw error;
    }
  }
}

export const avatarCacheService = new AvatarCacheService();
