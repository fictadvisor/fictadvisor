import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Request } from 'express';
import { Reflector } from '@nestjs/core';
import { User } from '@prisma-client/fictadvisor';
import { NoPermissionException } from '../../../exceptions/no-permission.exception';
import { RequestUtil } from '../../../utils/request.util';
import { PermissionService } from '../../../../modules/permission/v2/permission.service';

@Injectable()
export class PermissionGuard implements CanActivate {
  // Stateless on purpose: Nest shares one guard instance between all concurrent requests.
  constructor (
    private permissionService: PermissionService,
    private reflector: Reflector,
  ) {}

  async canActivate (context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<Request>();
    const user: User = request.user as User;
    const permissions = this.getPermissions(context, request);

    for (const permission of permissions) {
      if (user == null) {
        return true;
      }

      const hasPermission = await this.permissionService.hasPermission(user.id, permission);
      if (hasPermission) return true;
    }
    throw new NoPermissionException();
  }

  getPermissions (context: ExecutionContext, request: Request): string[] {
    const permissions = this.reflector.get('permissions', context.getHandler());
    return permissions.map((permission) => this.getPermission(permission, request));
  }

  getPermission (permission: string, request: Request): string {
    return permission
      .split('.')
      .map((part) => this.getPart(part, request))
      .join('.');
  }

  getPart (part: string, request: Request): string {
    if (part.startsWith('$')) {
      const newPart = RequestUtil.get(request, part.slice(1));
      if (!newPart) {
        throw new NoPermissionException();
      }
      return newPart;
    }

    return part;
  }

}
