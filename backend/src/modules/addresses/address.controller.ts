import type { Request, Response } from 'express';
import { sendSuccess } from '../../core/http/apiResponse.js';
import { validated } from '../../core/middleware/validate.js';
import type { CreateAddressInput, UpdateAddressInput } from './address.schema.js';
import type { AddressService } from './address.service.js';

export class AddressController {
  constructor(private readonly service: AddressService) {}

  create = async (_req: Request, res: Response): Promise<void> => {
    const { body, params } = validated<CreateAddressInput, unknown, { id: string }>(res);
    sendSuccess(res, await this.service.create(res.locals.auth!, params.id, body), { status: 201 });
  };

  list = async (_req: Request, res: Response): Promise<void> => {
    const { params } = validated<unknown, unknown, { id: string }>(res);
    sendSuccess(res, await this.service.list(res.locals.auth!, params.id));
  };

  update = async (_req: Request, res: Response): Promise<void> => {
    const { body, params } = validated<UpdateAddressInput, unknown, { addressId: string }>(res);
    sendSuccess(res, await this.service.update(res.locals.auth!, params.addressId, body));
  };

  remove = async (_req: Request, res: Response): Promise<void> => {
    const { params } = validated<unknown, unknown, { addressId: string }>(res);
    await this.service.delete(res.locals.auth!, params.addressId);
    sendSuccess(res, { deleted: true });
  };
}
