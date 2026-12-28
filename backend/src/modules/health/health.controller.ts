import type { Request, Response } from 'express';
import { sendSuccess } from '../../core/http/apiResponse.js';
import type { HealthService } from './health.service.js';

export class HealthController {
  constructor(private readonly service: HealthService) {}

  check = (_req: Request, res: Response): void => {
    const status = this.service.getStatus();
    sendSuccess(res, status, { status: status.status === 'ok' ? 200 : 503 });
  };
}
