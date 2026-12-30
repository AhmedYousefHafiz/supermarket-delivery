import type { Request, Response } from 'express';
import { sendSuccess } from '../../core/http/apiResponse.js';
import { validated } from '../../core/middleware/validate.js';
import type { CreateOfferInput, UpdateOfferInput } from './offer.schema.js';
import type { OfferService } from './offer.service.js';

type IdParams = { id: string };

export class OfferController {
  constructor(private readonly service: OfferService) {}

  list = async (_req: Request, res: Response): Promise<void> => {
    sendSuccess(res, await this.service.list(res.locals.auth!));
  };

  create = async (_req: Request, res: Response): Promise<void> => {
    sendSuccess(res, await this.service.create(validated<CreateOfferInput>(res).body), {
      status: 201,
    });
  };

  update = async (_req: Request, res: Response): Promise<void> => {
    const { body, params } = validated<UpdateOfferInput, unknown, IdParams>(res);
    sendSuccess(res, await this.service.update(params.id, body));
  };

  remove = async (_req: Request, res: Response): Promise<void> => {
    await this.service.remove(validated<unknown, unknown, IdParams>(res).params.id);
    res.status(204).end();
  };
}
