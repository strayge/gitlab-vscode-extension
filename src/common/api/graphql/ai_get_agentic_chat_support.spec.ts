import { GitLabPlatformForProject } from '../../platform/gitlab_platform';
import { log } from '../../log';
import { getAgenticChatSupport } from './ai_get_agentic_chat_support';

jest.mock('../../log', () => ({
  log: {
    error: jest.fn(),
    info: jest.fn(),
  },
}));

describe('getAgenticChatSupport', () => {
  const mockProjectPath = 'group/project';
  let mockPlatform: Partial<GitLabPlatformForProject>;

  beforeEach(() => {
    mockPlatform = {
      fetchFromApi: jest.fn(),
    };
    jest.clearAllMocks();
  });

  it('returns hasAgenticChatSupport: false when no projectPath is provided', async () => {
    const result = await getAgenticChatSupport(mockPlatform as GitLabPlatformForProject, undefined);

    expect(result).toEqual({ hasAgenticChatSupport: false });
    expect(log.error).toHaveBeenCalledWith(
      'No GitLab projectPath provided for agentic chat support check.',
    );
  });

  it('returns hasAgenticChatSupport: false when no platform is provided', async () => {
    const result = await getAgenticChatSupport(undefined, mockProjectPath);

    expect(result).toEqual({ hasAgenticChatSupport: false });
    expect(log.error).toHaveBeenCalledWith('No platform provided for agentic chat support check.');
  });

  it('returns hasAgenticChatSupport: true when duoAgenticChatAvailable is true', async () => {
    (mockPlatform.fetchFromApi as jest.Mock).mockResolvedValue({
      project: {
        duoAgenticChatAvailable: true,
      },
    });

    const result = await getAgenticChatSupport(
      mockPlatform as GitLabPlatformForProject,
      mockProjectPath,
    );

    expect(result).toEqual({
      hasAgenticChatSupport: true,
      platform: mockPlatform,
    });
    expect(mockPlatform.fetchFromApi).toHaveBeenCalledWith({
      type: 'graphql',
      query: expect.any(String),
      variables: { projectPath: mockProjectPath },
    });
  });

  it('returns hasAgenticChatSupport: false when duoAgenticChatAvailable is false', async () => {
    (mockPlatform.fetchFromApi as jest.Mock).mockResolvedValue({
      project: {
        duoAgenticChatAvailable: false,
      },
    });

    const result = await getAgenticChatSupport(
      mockPlatform as GitLabPlatformForProject,
      mockProjectPath,
    );

    expect(result).toEqual({ hasAgenticChatSupport: false });
    expect(log.info).toHaveBeenCalledWith(
      `${mockProjectPath} project does not have agentic chat support.`,
    );
  });

  it('returns hasAgenticChatSupport: false when API call throws an error', async () => {
    const mockError = new Error('API error');
    (mockPlatform.fetchFromApi as jest.Mock).mockRejectedValue(mockError);

    const result = await getAgenticChatSupport(
      mockPlatform as GitLabPlatformForProject,
      mockProjectPath,
    );

    expect(result).toEqual({ hasAgenticChatSupport: false });
    expect(log.error).toHaveBeenCalledWith(mockError);
  });
});
