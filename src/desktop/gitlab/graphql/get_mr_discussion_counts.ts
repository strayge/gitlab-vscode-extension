import { gql } from 'graphql-request';
import { GraphQLRequest } from '../../../common/platform/web_ide';

export interface GetMrDiscussionCountsResult {
  project?: {
    mergeRequest?: {
      resolvedDiscussionsCount: number;
      resolvableDiscussionsCount: number;
    };
  };
}

const getMrDiscussionCountsQuery = gql`
  query GetMrDiscussionCounts($namespaceWithPath: ID!, $iid: String!) {
    project(fullPath: $namespaceWithPath) {
      mergeRequest(iid: $iid) {
        resolvedDiscussionsCount
        resolvableDiscussionsCount
      }
    }
  }
`;

export const getMrDiscussionCounts = (
  namespaceWithPath: string,
  iid: string,
): GraphQLRequest<GetMrDiscussionCountsResult> => ({
  type: 'graphql',
  query: getMrDiscussionCountsQuery,
  variables: { namespaceWithPath, iid },
});
