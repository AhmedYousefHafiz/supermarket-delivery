import type { Request, Response } from 'express';
import { sendSuccess } from '../../core/http/apiResponse.js';
import { validated } from '../../core/middleware/validate.js';
import { requestContext } from '../audit/audit.service.js';
import type {
  CreateCustomerInput,
  SearchCustomersQuery,
  UpdateCustomerInput,
} from './customer.schema.js';
import type { CustomerService } from './customer.service.js';

type IdParams = { id: string };

export class CustomerController {
  constructor(private readonly service: CustomerService) {}

  create = async (req: Request, res: Response): Promise<void> => {
    const { body } = validated<CreateCustomerInput>(res);
    sendSuccess(
      res,
      await this.service.createByStaff(res.locals.auth!, body, requestContext(req)),
      {
        status: 201,
      },
    );
  };

  search = async (_req: Request, res: Response): Promise<void> => {
    const { items, meta } = await this.service.search(
      validated<unknown, SearchCustomersQuery>(res).query,
    );
    sendSuccess(res, items, { meta });
  };

  get = async (_req: Request, res: Response): Promise<void> => {
    const { params } = validated<unknown, unknown, IdParams>(res);
    sendSuccess(res, await this.service.getById(res.locals.auth!, params.id));
  };

  update = async (req: Request, res: Response): Promise<void> => {
    const { body, params } = validated<UpdateCustomerInput, unknown, IdParams>(res);
    sendSuccess(
      res,
      await this.service.update(res.locals.auth!, params.id, body, requestContext(req)),
    );
  };
}
