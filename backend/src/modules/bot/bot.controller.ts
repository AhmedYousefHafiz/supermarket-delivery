import type { Request, Response } from 'express';
import { sendSuccess } from '../../core/http/apiResponse.js';
import { validated } from '../../core/middleware/validate.js';
import { requestContext } from '../audit/audit.service.js';
import type { BotCreateOrderInput, BotLookupInput } from './bot.schema.js';
import type { BotService } from './bot.service.js';

export class BotController {
  constructor(private readonly service: BotService) {}

  lookup = async (_req: Request, res: Response): Promise<void> => {
    sendSuccess(res, await this.service.lookup(validated<BotLookupInput>(res).body.mobile));
  };

  createOrder = async (req: Request, res: Response): Promise<void> => {
    const result = await this.service.createOrder(
      validated<BotCreateOrderInput>(res).body,
      requestContext(req),
    );
    sendSuccess(res, result, { status: result.created ? 201 : 200 });
  };
}
