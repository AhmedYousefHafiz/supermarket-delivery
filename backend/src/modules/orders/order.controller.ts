import type { Request, Response } from 'express';
import { sendSuccess } from '../../core/http/apiResponse.js';
import { validated } from '../../core/middleware/validate.js';
import { requestContext } from '../audit/audit.service.js';
import type {
  AssignOrderInput,
  EditOrderInput,
  ListOrdersQuery,
  PlaceOrderInput,
  StaffPlaceOrderInput,
  UpdateOrderStatusInput,
} from './order.schema.js';
import type { OrderService } from './order.service.js';

type IdParams = { id: string };

export class OrderController {
  constructor(private readonly service: OrderService) {}

  list = async (_req: Request, res: Response): Promise<void> => {
    const { items, meta } = await this.service.list(
      validated<unknown, ListOrdersQuery>(res).query,
      res.locals.auth!,
    );
    sendSuccess(res, items, { meta });
  };

  overview = async (_req: Request, res: Response): Promise<void> => {
    sendSuccess(res, await this.service.overview());
  };

  mine = async (_req: Request, res: Response): Promise<void> => {
    sendSuccess(res, await this.service.listForCustomer(res.locals.auth!, 10));
  };

  place = async (req: Request, res: Response): Promise<void> => {
    const { body } = validated<PlaceOrderInput>(res);
    sendSuccess(res, await this.service.place(res.locals.auth!, body, requestContext(req)), {
      status: 201,
    });
  };

  placeForCustomer = async (req: Request, res: Response): Promise<void> => {
    const { body } = validated<StaffPlaceOrderInput>(res);
    sendSuccess(
      res,
      await this.service.placeForCustomer(res.locals.auth!, body, requestContext(req)),
      { status: 201 },
    );
  };

  edit = async (req: Request, res: Response): Promise<void> => {
    const { body, params } = validated<EditOrderInput, unknown, IdParams>(res);
    sendSuccess(
      res,
      await this.service.edit(res.locals.auth!, params.id, body, requestContext(req)),
    );
  };

  get = async (_req: Request, res: Response): Promise<void> => {
    sendSuccess(
      res,
      await this.service.getById(
        validated<unknown, unknown, IdParams>(res).params.id,
        res.locals.auth!,
      ),
    );
  };

  assign = async (req: Request, res: Response): Promise<void> => {
    const { body, params } = validated<AssignOrderInput, unknown, IdParams>(res);
    sendSuccess(
      res,
      await this.service.assign(res.locals.auth!, params.id, body, requestContext(req)),
    );
  };

  updateStatus = async (req: Request, res: Response): Promise<void> => {
    const { body, params } = validated<UpdateOrderStatusInput, unknown, IdParams>(res);
    sendSuccess(
      res,
      await this.service.updateStatus(res.locals.auth!, params.id, body, requestContext(req)),
    );
  };
}
