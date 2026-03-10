import { mr } from '../../test_utils/entities';
import { approveMr } from './approve_mr';

describe('approveMr', () => {
  it('creates request', () => {
    expect(approveMr(mr)).toEqual({
      type: 'rest',
      method: 'POST',
      path: `/projects/${mr.project_id}/merge_requests/${mr.iid}/approve`,
    });
  });
});
