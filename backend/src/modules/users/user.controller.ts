import type { Request, Response } from 'express';
import { sendSuccess } from '../../core/http/apiResponse.js';
import { validated } from '../../core/middleware/validate.js';
import { requestContext } from '../audit/audit.service.js';
import type { CreateUserInput, ListUsersQuery, UpdateUserInput } from './user.schema.js';
import type { UserService } from './user.service.js';

type IdParams = { id: string };

export class UserController {
  constructor(private readonly service: UserService) {}

  create = async (req: Request, res: Response): Promise<void> => {
    const { body } = validated<CreateUserInput>(res);
    sendSuccess(res, await this.service.create(res.locals.auth!, body, requestContext(req)), {
      status: 201,
    });
  };

  list = async (_req: Request, res: Response): Promise<void> => {
    const { query } = validated<unknown, ListUsersQuery>(res);
    const { items, meta } = await this.service.list(res.locals.auth!, query);
    sendSuccess(res, items, { meta });
  };

  get = async (_req: Request, res: Response): Promise<void> => {
    const { params } = validated<unknown, unknown, IdParams>(res);
    sendSuccess(res, await this.service.getById(res.locals.auth!, params.id));
  };

  update = async (req: Request, res: Response): Promise<void> => {
    const { body, params } = validated<UpdateUserInput, unknown, IdParams>(res);
    sendSuccess(
      res,
      await this.service.update(res.locals.auth!, params.id, body, requestContext(req)),
    );
  };

  setStatus = async (req: Request, res: Response): Promise<void> => {
    const { body, params } = validated<{ isActive: boolean }, unknown, IdParams>(res);
    sendSuccess(
      res,
      await this.service.setStatus(res.locals.auth!, params.id, body.isActive, requestContext(req)),
    );
  };
}
