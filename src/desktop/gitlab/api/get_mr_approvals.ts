import { GetRequest } from '../../../common/platform/web_ide';

export const getMrApprovals = (mr: RestMr): GetRequest<RestMrApprovals> => ({
  type: 'rest',
  method: 'GET',
  path: `/projects/${mr.project_id}/merge_requests/${mr.iid}/approvals`,
});
