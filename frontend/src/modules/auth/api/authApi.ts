import { env } from '../../../core/config/env';
import { httpClient, unwrap } from '../../../core/api/httpClient';
import { mockLogin, mockSendOtp, mockVerifyOtp } from '../mock/mockAuth';
import type { LoginResult } from '../types';

export function login(identifier: string, password: string): Promise<LoginResult> {
  if (env.useMocks) return mockLogin(identifier, password);
  return unwrap<LoginResult>(httpClient.post('/auth/login', { identifier, password }));
}

export interface OtpSent {
  resendAfterSeconds: number;
}

interface CustomerSession {
  accessToken: string;
  customer: { id: string; fullName: string; email?: string; mobile: string };
}

export async function sendOtp(mobile: string): Promise<OtpSent> {
  if (env.useMocks) return mockSendOtp();
  const data = await unwrap<OtpSent>(httpClient.post('/auth/customer/send-otp', { mobile }));
  return { resendAfterSeconds: data.resendAfterSeconds };
}

export async function verifyOtp(
  mobile: string,
  code: string,
  fullName?: string,
): Promise<LoginResult> {
  if (env.useMocks) return mockVerifyOtp(mobile, code, fullName);
  const session = await unwrap<CustomerSession>(
    httpClient.post('/auth/customer/verify-otp', { mobile, code, fullName: fullName || undefined }),
  );
  return {
    accessToken: session.accessToken,
    user: {
      id: session.customer.id,
      email: session.customer.email ?? session.customer.mobile,
      fullName: session.customer.fullName,
      role: 'customer',
    },
  };
}

/** Whether customers must confirm an SMS code; mocks always do. */
export async function getCustomerOtpRequired(): Promise<boolean> {
  if (env.useMocks) return true;
  const data = await unwrap<{ customerOtpRequired: boolean }>(httpClient.get('/auth/config'));
  return data.customerOtpRequired;
}

export async function loginCustomerByMobile(
  mobile: string,
  fullName?: string,
): Promise<LoginResult> {
  const session = await unwrap<CustomerSession>(
    httpClient.post('/auth/customer/login', { mobile, fullName: fullName || undefined }),
  );
  return {
    accessToken: session.accessToken,
    user: {
      id: session.customer.id,
      email: session.customer.email ?? session.customer.mobile,
      fullName: session.customer.fullName,
      role: 'customer',
    },
  };
}
