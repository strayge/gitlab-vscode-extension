import assert from 'assert';
import { Cable } from '@anycable/core';
import { GitLabPlatformManagerForChat } from './get_platform_manager_for_chat';
import { createFakeCable, gitlabPlatformForAccount } from '../test_utils/entities';
import { GitLabChatApi, AI_ACTIONS, AI_MESSAGES_QUERY } from './gitlab_chat_api';
import { API_PULLING } from './api/pulling';
import { createFakePartial } from '../test_utils/create_fake_partial';
import { SPECIAL_MESSAGES, PLATFORM_ORIGIN } from './constants';

API_PULLING.interval = 1; // wait only 1ms between pulling attempts.

const mockedMutationResponse = {
  aiAction: { requestId: '123', errors: [] as string[] },
};

const mockedQueryResponse = {
  aiMessages: {
    nodes: [
      {
        content: 'test',
        requestId: '123',
        role: 'assistant',
        errors: ['bar'],
        timestamp: '2023-01-01 01:01:01',
        extras: {
          sources: ['foo'],
        },
      },
    ],
  },
};

const mockedEmptyQueryResponse = {
  aiMessages: { nodes: [] },
};

const mockPrompt = 'What is a fork?';
const mockGetProjectGqlId = jest.fn(
  async (): Promise<string | undefined> => 'gid://gitlab/Project/123',
);

describe('GitLabChatApi', () => {
  let makeApiRequest: jest.Mock;
  let manager;
  let cable: Cable;
  let gitlabChatApi: GitLabChatApi;

  const createManager = (
    queryContent = mockedQueryResponse,
    mutationContent = mockedMutationResponse,
  ): GitLabPlatformManagerForChat => {
    makeApiRequest = jest.fn(async <T>(params: any): Promise<T> => {
      let response;
      if (params?.query === AI_ACTIONS.chat) {
        response = mutationContent as T;
      } else {
        response = queryContent as T;
      }
      return response;
    });

    return createFakePartial<GitLabPlatformManagerForChat>({
      getProjectGqlId: mockGetProjectGqlId,
      getGitLabPlatform: jest.fn(async () => ({
        ...gitlabPlatformForAccount,
        connectToCable: async () => cable,
        fetchFromApi: makeApiRequest,
      })),
    });
  };

  beforeEach(async () => {
    cable = createFakeCable();
    manager = createManager(mockedQueryResponse);
    gitlabChatApi = new GitLabChatApi(manager);
  });

  describe('getAiMessage', () => {
    it('returns first message with given requestId and role', async () => {
      const expectedMessage = mockedQueryResponse.aiMessages.nodes[0];

      const response = await gitlabChatApi.pullAiMessage(
        expectedMessage.requestId,
        expectedMessage.role,
      );

      assert(response.type === 'message');

      const [[aiMessagesQuery]] = makeApiRequest.mock.calls;

      expect(aiMessagesQuery.query).toBe(AI_MESSAGES_QUERY);
      expect(response.content).toBe(expectedMessage.content);
      expect(response.requestId).toBe(expectedMessage.requestId);
      expect(response.errors).toStrictEqual(expectedMessage.errors);
      expect(response.timestamp).toStrictEqual(expectedMessage.timestamp);
      expect(response.extras).toStrictEqual(expectedMessage.extras);
    });

    it('returns an error if pulling timeout is reached', async () => {
      manager = createManager(mockedEmptyQueryResponse);
      gitlabChatApi = new GitLabChatApi(manager);

      const response = await gitlabChatApi.pullAiMessage('123', 'assistant');

      expect(response.requestId).toBe('123');
      expect(response.errors).toContainEqual('Reached timeout while fetching response.');
    });
  });

  describe('subscribeToUpdates', () => {
    const createChunkMessage = (chunkId: string) => ({
      result: { data: { aiCompletionResponse: { role: 'assistant', chunkId } } },
    });
    const createFullMessage = () => ({
      result: { data: { aiCompletionResponse: { role: 'assistant' } } }, // no chunkId means a full message
    });

    it('stops processing messages once fullMessage is received', async () => {
      const callback = jest.fn();
      await gitlabChatApi.subscribeToUpdates(callback, 'xyz');
      const channel = jest.mocked(cable.subscribe).mock.calls[0][0];
      channel.receive(createChunkMessage('1'));
      channel.receive(createFullMessage());
      channel.receive(createChunkMessage('2')); // this one gets ignored

      expect(callback).toHaveBeenCalledTimes(2);
    });
  });

  describe('processNewUserPrompt', () => {
    it('sends user prompt as mutation', async () => {
      const response = await gitlabChatApi.processNewUserPrompt(mockPrompt);

      expect(response.aiAction).toBe(mockedMutationResponse.aiAction);

      const [[aiActionMutation]] = makeApiRequest.mock.calls;

      expect(aiActionMutation.query).toBe(AI_ACTIONS.chat);
      expect(aiActionMutation.variables.currentFileContext).toStrictEqual(undefined);
      expect(aiActionMutation.variables.resourceId).toBe('gid://gitlab/Project/123');
      expect(aiActionMutation.variables.platformOrigin).toBe(PLATFORM_ORIGIN);
    });

    it('sets resourceId to null when project is not available', async () => {
      mockGetProjectGqlId.mockResolvedValueOnce(undefined);

      await gitlabChatApi.processNewUserPrompt(mockPrompt);

      const [[aiActionMutation]] = makeApiRequest.mock.calls;

      expect(aiActionMutation.variables.resourceId).toBe(null);
      expect(aiActionMutation.variables.platformOrigin).toBe(PLATFORM_ORIGIN);
    });

    it('when active file context is provided it also sends it with the prompt', async () => {
      const fileContext = {
        fileName: 'foo.rb',
        selectedText: 'selected_text',
        contentAboveCursor: 'before_text',
        contentBelowCursor: 'after_text',
      };

      const response = await gitlabChatApi.processNewUserPrompt(mockPrompt, undefined, fileContext);

      expect(response.aiAction).toBe(mockedMutationResponse.aiAction);

      const [[aiActionMutation]] = makeApiRequest.mock.calls;

      expect(aiActionMutation.query).toBe(AI_ACTIONS.chat);
      expect(aiActionMutation.variables.currentFileContext).toStrictEqual(fileContext);
      expect(aiActionMutation.variables.resourceId).toBe('gid://gitlab/Project/123');
      expect(aiActionMutation.variables.platformOrigin).toBe(PLATFORM_ORIGIN);
    });
  });

  describe('cleanChat', () => {
    it('sends the correct variables to chat mutation', async () => {
      await gitlabChatApi.cleanChat();
      expect(makeApiRequest).toHaveBeenCalledWith({
        query: AI_ACTIONS.chat,
        type: 'graphql',
        variables: {
          currentFileContext: undefined,
          question: SPECIAL_MESSAGES.CLEAN,
          resourceId: 'gid://gitlab/Project/123',
        },
      });
    });
  });
});
