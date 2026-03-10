import { mr } from '../../test_utils/entities';
import { getMrApprovals } from './get_mr_approvals';

describe('getMrApprovals', () => {
  it('creates request', () => {
    expect(getMrApprovals(mr)).toEqual({
      type: 'rest',
      method: 'GET',
      path: `/projects/${mr.project_id}/merge_requests/${mr.iid}/approvals`,
    });
  });
});
