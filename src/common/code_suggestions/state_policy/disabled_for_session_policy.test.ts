import { DISABLED_BY_USER, DisabledForSessionPolicy } from './disabled_for_session_policy';

describe('DisabledForSessionPolicy', () => {
  let policy: DisabledForSessionPolicy;

  beforeEach(() => {
    policy = new DisabledForSessionPolicy();
  });

  it('is userControlled', () => {
    expect(policy.userControlled).toBe(true);
  });

  it('is not engaged by default', () => {
    expect(policy.engaged).toBe(false);
    expect(policy.state).toBe(undefined);
  });

  it('can be toggled', () => {
    policy.setTemporaryDisabled(true);
    expect(policy.engaged).toBe(true);
    expect(policy.state).toBe(DISABLED_BY_USER);
  });

  it('triggers change', () => {
    const listener = jest.fn();
    policy.onEngagedChange(listener);
    policy.setTemporaryDisabled(true);

    expect(listener).toHaveBeenCalledWith(true);
  });
});
