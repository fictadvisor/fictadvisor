import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Request } from 'express';
import { GroupRepository } from '../../../../database/v2/repositories/group.repository';
import { RequestUtil } from '../../../utils/request.util';
import { InvalidEntityIdException } from '../../../exceptions/invalid-entity-id.exception';

@Injectable()
export class GroupByDisciplineGuard implements CanActivate {
  constructor (private groupRepository: GroupRepository) {}

  async canActivate (context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<Request>();
    const disciplineId = RequestUtil.get(request, 'disciplineId');
    const group = await this.groupRepository.findOne({
      disciplines: {
        some: {
          id: disciplineId,
        },
      },
    });
    if (!group) {
      throw new InvalidEntityIdException('Discipline');
    }
    // Express 5's req.query is a getter that returns a fresh parsed object on
    // each access, so mutating it doesn't persist to the PermissionGuard. Write
    // to req.params (a stable object). RequestUtil.get rejects a request whose
    // query or body names a different groupId, so it cannot override this one.
    request.params.groupId = group.id;
    return true;
  }
}
