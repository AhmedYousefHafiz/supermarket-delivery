import type { LoginResult, UserRole } from '../types';

const NAMES: Record<UserRole, string> = {
  customer: 'Mona Hassan',
  employee: 'Omar Khaled',
  admin: 'Layla Ibrahim',
  delivery: 'Karim Adel',
};

/** Demo-only login: the role is derived from the email prefix; no credentials are stored. */
export async function mockLogin(email: string, password: string): Promise<LoginResult> {
  await new Promise((resolve) => setTimeout(resolve, 400));
  const role = email.split('@')[0]?.toLowerCase();
  if (
    password.length < 8 ||
    (role !== 'customer' && role !== 'employee' && role !== 'admin' && role !== 'delivery')
  ) {
    throw new Error('Invalid email or password');
  }
  return {
    accessToken: `mock-token-${role}`,
    user: { id: `mock-${role}`, email, fullName: NAMES[role], role },
  };
}

export const MOCK_OTP = '123456';

export async function mockSendOtp(): Promise<{ resendAfterSeconds: number }> {
  await new Promise((resolve) => setTimeout(resolve, 300));
  return { resendAfterSeconds: 30 };
}

/** Demo-only: any mobile works with the fixed code; no name prompt in mock mode. */
export async function mockVerifyOtp(
  mobile: string,
  code: string,
  fullName?: string,
): Promise<LoginResult> {
  await new Promise((resolve) => setTimeout(resolve, 300));
  if (code !== MOCK_OTP) throw new Error('Invalid verification code');
  return {
    accessToken: 'mock-token-customer',
    user: {
      id: 'mock-customer',
      email: mobile,
      fullName: fullName || NAMES.customer,
      role: 'customer',
    },
  };
}
