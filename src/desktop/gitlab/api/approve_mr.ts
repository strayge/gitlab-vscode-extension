import { PostRequest } from '../../../common/platform/web_ide';

export const approveMr = (mr: RestMr): PostRequest<RestMrApprovals> => ({
  type: 'rest',
  method: 'POST',
  path: `/projects/${mr.project_id}/merge_requests/${mr.iid}/approve`,
});
