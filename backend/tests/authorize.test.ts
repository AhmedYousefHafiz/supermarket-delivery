import type { NextFunction, Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { authorize } from '../src/core/middleware/authenticate.js';

function run(role?: 'customer' | 'admin') {
  const next = vi.fn() as unknown as NextFunction & ReturnType<typeof vi.fn>;
  const res = { locals: role ? { auth: { sub: '1', role } } : {} } as unknown as Response;
  authorize('admin')({} as Request, res, next);
  return (next as unknown as ReturnType<typeof vi.fn>).mock.calls[0]?.[0];
}

describe('authorize', () => {
  it('allows permitted roles', () => expect(run('admin')).toBeUndefined());
  it('forbids other roles', () => expect(run('customer')).toMatchObject({ statusCode: 403 }));
  it('requires authentication', () => expect(run()).toMatchObject({ statusCode: 401 }));
});
