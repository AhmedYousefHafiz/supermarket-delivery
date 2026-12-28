import { env } from '../../config/env.js';
import type { Request, Response } from 'express';
import { sendSuccess } from '../../core/http/apiResponse.js';
import { validated } from '../../core/middleware/validate.js';
import { requestContext } from '../audit/audit.service.js';
import type {
  EmployeeLoginInput,
  LegacyLoginInput,
  RefreshInput,
  CustomerLoginInput,
  SendOtpInput,
  VerifyOtpInput,
} from './auth.schema.js';
import type { AuthService } from './auth.service.js';
import type { CustomerAuthService } from './customerAuth.service.js';

export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly customerAuth: CustomerAuthService,
  ) {}

  employeeLogin = async (req: Request, res: Response): Promise<void> => {
    const { identifier, password } = validated<EmployeeLoginInput>(res).body;
    sendSuccess(res, await this.auth.employeeLogin(identifier, password, requestContext(req)));
  };

  /** Phase 1 shape: `{ accessToken, user }` with the UI's coarse role (customer|employee|admin). */
  legacyLogin = async (req: Request, res: Response): Promise<void> => {
    const { identifier, email, password } = validated<LegacyLoginInput>(res).body;
    const result = await this.auth.employeeLogin(
      (identifier ?? email)!,
      password,
      requestContext(req),
    );
    sendSuccess(res, {
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
      user: {
        id: result.user.id,
        email: result.user.email,
        fullName: result.user.fullName,
        role:
          result.user.role === 'admin' || result.user.role === 'delivery'
            ? result.user.role
            : 'employee',
      },
    });
  };

  sendOtp = async (_req: Request, res: Response): Promise<void> => {
    const { mobile } = validated<SendOtpInput>(res).body;
    sendSuccess(res, await this.customerAuth.sendOtp(mobile));
  };

  verifyOtp = async (req: Request, res: Response): Promise<void> => {
    const { mobile, code, fullName } = validated<VerifyOtpInput>(res).body;
    sendSuccess(
      res,
      await this.customerAuth.verifyOtp(mobile, code, fullName, requestContext(req)),
    );
  };

  customerLogin = async (req: Request, res: Response): Promise<void> => {
    const { mobile, fullName } = validated<CustomerLoginInput>(res).body;
    sendSuccess(
      res,
      await this.customerAuth.loginWithoutOtp(mobile, fullName, requestContext(req)),
    );
  };

  config = async (_req: Request, res: Response): Promise<void> => {
    sendSuccess(res, { customerOtpRequired: env.CUSTOMER_OTP_REQUIRED });
  };

  refresh = async (req: Request, res: Response): Promise<void> => {
    sendSuccess(
      res,
      await this.auth.refresh(validated<RefreshInput>(res).body.refreshToken, requestContext(req)),
    );
  };

  logout = async (req: Request, res: Response): Promise<void> => {
    await this.auth.logout(validated<RefreshInput>(res).body.refreshToken, requestContext(req));
    sendSuccess(res, { loggedOut: true });
  };

  me = async (_req: Request, res: Response): Promise<void> => {
    sendSuccess(res, await this.auth.me(res.locals.auth!));
  };
}
