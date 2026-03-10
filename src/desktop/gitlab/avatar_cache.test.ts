import { promises as fs } from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';
import fetchLogged from '../../common/fetch_logged';
import { createExtensionContext } from '../../common/test_utils/entities';
import { createFakePartial } from '../../common/test_utils/create_fake_partial';
import { avatarCacheService, AvatarCacheService } from './avatar_cache';

jest.mock('../../common/fetch_logged');

const createMockResponse = ({
  status = 200,
  body = 'avatar-bytes',
  contentType = 'image/png',
}: {
  status?: number;
  body?: string;
  contentType?: string;
}) =>
  createFakePartial<Response>({
    ok: status >= 200 && status < 400,
    status,
    headers: new Headers({ 'content-type': contentType }),
    arrayBuffer: async () => Uint8Array.from(Buffer.from(body)).buffer,
  });

describe('AvatarCacheService', () => {
  let service: AvatarCacheService;
  let cacheRoot: string;
  let avatarUrl: string;

  beforeEach(async () => {
    cacheRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'avatar-cache-'));
    avatarUrl = 'http://gitlab.example.com/uploads/-/system/user/avatar/1/avatar.png';
    service = new AvatarCacheService();
    service.init({
      ...createExtensionContext(),
      globalStorageUri: vscode.Uri.file(cacheRoot),
    } as vscode.ExtensionContext);
    jest.mocked(fetchLogged).mockReset();
  });

  afterEach(async () => {
    service.clearInMemoryCache();
    avatarCacheService.clearInMemoryCache();
    await fs.rm(cacheRoot, { recursive: true, force: true });
  });

  it('downloads missing avatars and returns a local file uri', async () => {
    jest.mocked(fetchLogged).mockResolvedValue(createMockResponse({}));

    const uri = await service.getAvatarUri(avatarUrl);

    expect(uri?.scheme).toBe('file');
    expect(uri?.fsPath).toContain(path.join(cacheRoot, 'avatars'));
    const savedFile = await fs.readFile(uri!.fsPath, 'utf8');
    expect(savedFile).toBe('avatar-bytes');
  });

  it('returns cached avatars without redownloading fresh files', async () => {
    jest.mocked(fetchLogged).mockResolvedValue(createMockResponse({}));

    const firstUri = await service.getAvatarUri(avatarUrl);
    jest.mocked(fetchLogged).mockClear();

    const secondUri = await service.getAvatarUri(avatarUrl);

    expect(secondUri?.fsPath).toBe(firstUri?.fsPath);
    expect(fetchLogged).not.toHaveBeenCalled();
  });

  it('refreshes stale cached avatars after seven days', async () => {
    jest.mocked(fetchLogged)
      .mockResolvedValueOnce(createMockResponse({ body: 'old-avatar' }))
      .mockResolvedValueOnce(createMockResponse({ body: 'new-avatar' }));

    const uri = await service.getAvatarUri(avatarUrl);
    const staleDate = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
    await fs.utimes(uri!.fsPath, staleDate, staleDate);
    service.clearInMemoryCache();

    await service.getAvatarUri(avatarUrl);

    expect(fetchLogged).toHaveBeenCalledTimes(2);
    expect(await fs.readFile(uri!.fsPath, 'utf8')).toBe('new-avatar');
  });

  it('removes files older than thirty days during cleanup', async () => {
    const avatarsDirectory = path.join(cacheRoot, 'avatars');
    await fs.mkdir(avatarsDirectory, { recursive: true });
    const staleUri = vscode.Uri.file(path.join(avatarsDirectory, 'stale.img'));
    await fs.writeFile(staleUri.fsPath, 'stale-avatar');
    const staleDate = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000);
    await fs.utimes(staleUri.fsPath, staleDate, staleDate);
    jest.mocked(fetchLogged).mockResolvedValue(createMockResponse({}));

    await service.getAvatarUri('https://gitlab.example.com/avatar/new.png');

    await expect(fs.stat(staleUri.fsPath)).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('prunes oldest files when cache exceeds the maximum avatar count', async () => {
    const avatarsDirectory = path.join(cacheRoot, 'avatars');
    await fs.mkdir(avatarsDirectory, { recursive: true });

    const now = Date.now();
    await Promise.all(
      Array.from({ length: 1001 }, async (_, index) => {
        const filePath = path.join(avatarsDirectory, `${index}.img`);
        await fs.writeFile(filePath, String(index));
        const fileDate = new Date(now - (1001 - index) * 1000);
        await fs.utimes(filePath, fileDate, fileDate);
      }),
    );

    jest.mocked(fetchLogged).mockResolvedValue(createMockResponse({}));

    await service.getAvatarUri(avatarUrl);

    const remainingFiles = await fs.readdir(avatarsDirectory);
    expect(remainingFiles.length).toBeLessThanOrEqual(1000);
    expect(remainingFiles).not.toContain('0.img');
  });

  it('deduplicates in-flight requests for the same avatar url', async () => {
    let resolveFetch: ((value: Response) => void) | undefined;
    const pendingFetch = new Promise<Response>(resolve => {
      resolveFetch = resolve;
    });
    jest.mocked(fetchLogged).mockReturnValue(pendingFetch);

    const firstPromise = service.getAvatarUri(avatarUrl);
    const secondPromise = service.getAvatarUri(avatarUrl);
    resolveFetch?.(createMockResponse({}));

    const [firstUri, secondUri] = await Promise.all([firstPromise, secondPromise]);

    expect(fetchLogged).toHaveBeenCalledTimes(1);
    expect(firstUri?.fsPath).toBe(secondUri?.fsPath);
  });

  it('returns undefined when avatar download fails', async () => {
    jest.mocked(fetchLogged).mockResolvedValue(createMockResponse({ status: 404 }));

    const uri = await service.getAvatarUri(avatarUrl);

    expect(uri).toBeUndefined();
  });
});
