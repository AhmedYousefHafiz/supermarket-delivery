import { Router } from 'express';
import { authenticate } from '../../core/middleware/authenticate.js';
import { validate } from '../../core/middleware/validate.js';
import type { AuthController } from './auth.controller.js';
import {
  customerLoginSchema,
  employeeLoginSchema,
  legacyLoginSchema,
  refreshSchema,
  sendOtpSchema,
  verifyOtpSchema,
} from './auth.schema.js';

export function createAuthRouter(controller: AuthController): Router {
  const router = Router();
  router.post('/employee/login', validate({ body: employeeLoginSchema }), controller.employeeLogin);
  router.post('/customer/send-otp', validate({ body: sendOtpSchema }), controller.sendOtp);
  router.post('/customer/verify-otp', validate({ body: verifyOtpSchema }), controller.verifyOtp);
  router.post('/customer/login', validate({ body: customerLoginSchema }), controller.customerLogin);
  router.get('/config', controller.config);
  router.post('/refresh', validate({ body: refreshSchema }), controller.refresh);
  router.post('/logout', validate({ body: refreshSchema }), controller.logout);
  router.get('/me', authenticate, controller.me);
  // Deprecated Phase 1 endpoint used by the current frontend; prefer /employee/login.
  router.post('/login', validate({ body: legacyLoginSchema }), controller.legacyLogin);
  return router;
}
