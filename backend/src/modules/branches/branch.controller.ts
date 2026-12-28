import type { Request, Response } from 'express';
import { sendSuccess } from '../../core/http/apiResponse.js';
import { validated } from '../../core/middleware/validate.js';
import type { CreateBranchInput, ListBranchesQuery } from './branch.schema.js';
import type { BranchService } from './branch.service.js';

export class BranchController {
  constructor(private readonly service: BranchService) {}

  create = async (_req: Request, res: Response): Promise<void> => {
    sendSuccess(res, await this.service.create(validated<CreateBranchInput>(res).body), {
      status: 201,
    });
  };

  list = async (_req: Request, res: Response): Promise<void> => {
    const { items, meta } = await this.service.list(
      res.locals.auth!,
      validated<unknown, ListBranchesQuery>(res).query,
    );
    sendSuccess(res, items, { meta });
  };

  get = async (_req: Request, res: Response): Promise<void> => {
    sendSuccess(
      res,
      await this.service.getById(validated<unknown, unknown, { id: string }>(res).params.id),
    );
  };
}
