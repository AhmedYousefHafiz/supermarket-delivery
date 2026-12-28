import { describe, expect, it } from 'vitest';
import { mockLogin } from './mockAuth';

describe('mockLogin', () => {
  it('derives the role from the email prefix', async () => {
    const result = await mockLogin('employee@demo.com', 'password123');
    expect(result.user.role).toBe('employee');
    expect(result.accessToken).toBeTruthy();
  });

  it('rejects short passwords and unknown demo accounts', async () => {
    await expect(mockLogin('admin@demo.com', 'short')).rejects.toThrow();
    await expect(mockLogin('stranger@demo.com', 'password123')).rejects.toThrow();
  });
});
