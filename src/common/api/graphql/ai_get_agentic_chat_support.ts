import { gql } from 'graphql-request';
import { GraphQLRequest } from '../../platform/web_ide';
import { GitLabPlatformForProject } from '../../platform/gitlab_platform';
import { log } from '../../log';

const queryGetAgenticChatAvailability = gql`
  query getProject($projectPath: ID!) {
    project(fullPath: $projectPath) {
      duoAgenticChatAvailable
    }
  }
`;

export interface AgenticChatSupportResponseInterface {
  hasAgenticChatSupport: boolean;
  platform?: GitLabPlatformForProject;
}

export type AgenticChatAvailableResponseType = {
  project: {
    duoAgenticChatAvailable: boolean;
  };
};

export async function getAgenticChatSupport(
  platform?: GitLabPlatformForProject | undefined,
  projectPath?: string,
): Promise<AgenticChatSupportResponseInterface> {
  const request: GraphQLRequest<AgenticChatAvailableResponseType> = {
    type: 'graphql',
    query: queryGetAgenticChatAvailability,
    variables: { projectPath },
  };
  const noSupportResponse: AgenticChatSupportResponseInterface = { hasAgenticChatSupport: false };

  if (!projectPath) {
    log.error('No GitLab projectPath provided for agentic chat support check.');
    return noSupportResponse;
  }

  if (!platform) {
    log.error('No platform provided for agentic chat support check.');
    return noSupportResponse;
  }
  try {
    const {
      project: { duoAgenticChatAvailable },
    } = await platform.fetchFromApi(request);
    if (duoAgenticChatAvailable) {
      return {
        hasAgenticChatSupport: duoAgenticChatAvailable,
        platform,
      };
    }
    log.info(`${projectPath} project does not have agentic chat support.`);
    return noSupportResponse;
  } catch (e) {
    log.error(e);
    return noSupportResponse;
  }
}
