import { mr } from '../../test_utils/entities';
import { unapproveMr } from './unapprove_mr';

describe('unapproveMr', () => {
  it('creates request', () => {
    expect(unapproveMr(mr)).toEqual({
      type: 'rest',
      method: 'POST',
      path: `/projects/${mr.project_id}/merge_requests/${mr.iid}/unapprove`,
    });
  });
});
