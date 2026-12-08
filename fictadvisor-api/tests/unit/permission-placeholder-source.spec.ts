import { Body, CanActivate, Controller, ExecutionContext, INestApplication, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { PermissionGuard } from '../../src/common/guards/permission/v2/permission.guard';
import { SetPermissions } from '../../src/common/guards/permission/v2/set-permissions.meta';
import { PermissionService } from '../../src/modules/permission/v2/permission.service';
import { RequestUtil } from '../../src/common/utils/request.util';

// The PermissionGuard fills $groupId / $userId from the request. It used to read the query
// string first, so a caller who holds grants only for their own group or user could name
// themselves in ?groupId= / ?userId= and act on a different id from the route, and could
// override the groupId the GroupBy* guards derive into req.params.

const OWN_GROUP = 'group-own';
const OTHER_GROUP = 'group-other';
const OWN_USER = 'user-own';
const OTHER_USER = 'user-other';

class FakeUserGuard implements CanActivate {
  canActivate (context: ExecutionContext) {
    context.switchToHttp().getRequest().user = { id: OWN_USER };
    return true;
  }
}

// Stands in for GroupByDisciplineTeacherGuard: derives the real group into req.params.
class DeriveOtherGroupGuard implements CanActivate {
  canActivate (context: ExecutionContext) {
    context.switchToHttp().getRequest().params.groupId = OTHER_GROUP;
    return true;
  }
}

@Controller()
class TargetController {
  @SetPermissions('groups.$groupId.students.verify')
  @UseGuards(FakeUserGuard, PermissionGuard)
  @Patch('groups/:groupId/verify')
  verify (@Param('groupId') groupId: string) {
    return { groupId };
  }

  @SetPermissions('users.$userId.update')
  @UseGuards(FakeUserGuard, PermissionGuard)
  @Patch('users/:userId')
  updateUser (@Param('userId') userId: string) {
    return { userId };
  }

  @SetPermissions('groups.$groupId.answers.send')
  @UseGuards(FakeUserGuard, DeriveOtherGroupGuard, PermissionGuard)
  @Post('disciplineTeachers/:id/answers')
  answers () {
    return { ok: true };
  }

  @SetPermissions('groups.$groupId.disciplines.create')
  @UseGuards(FakeUserGuard, PermissionGuard)
  @Post('disciplines')
  createDiscipline (@Body('groupId') groupId: string) {
    return { groupId };
  }
}

describe('PermissionGuard placeholder source', () => {
  let app: INestApplication;
  const permissionService = {
    // The caller holds grants for their own group and their own user only.
    hasPermission: jest.fn(async (_userId: string, permission: string) =>
      permission.startsWith(`groups.${OWN_GROUP}.`) || permission.startsWith(`users.${OWN_USER}.`)),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [TargetController],
      providers: [{ provide: PermissionService, useValue: permissionService }],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    await app.init();
  });

  afterAll(() => app.close());

  const server = () => request(app.getHttpServer());

  it('allows the caller\'s own group and user', async () => {
    await server().patch(`/groups/${OWN_GROUP}/verify`).expect(200);
    await server().patch(`/users/${OWN_USER}`).expect(200);
  });

  it('denies another group, even with ?groupId=<own group>', async () => {
    await server().patch(`/groups/${OTHER_GROUP}/verify`).expect(403);
    await server().patch(`/groups/${OTHER_GROUP}/verify?groupId=${OWN_GROUP}`).expect(403);
  });

  it('denies another user, even with ?userId=<own id>', async () => {
    await server().patch(`/users/${OTHER_USER}?userId=${OWN_USER}`).expect(403);
  });

  it('does not let ?groupId= override the group a guard derived', async () => {
    await server().post(`/disciplineTeachers/dt-1/answers?groupId=${OWN_GROUP}`).expect(403);
  });

  it('denies a body groupId contradicted by the query string', async () => {
    await server().post(`/disciplines?groupId=${OWN_GROUP}`).send({ groupId: OTHER_GROUP }).expect(403);
    await server().post('/disciplines').send({ groupId: OWN_GROUP }).expect(201);
  });

  it('denies a repeated query value', async () => {
    await server().patch(`/groups/${OWN_GROUP}/verify?groupId=${OWN_GROUP}&groupId=${OTHER_GROUP}`).expect(403);
  });
});

describe('RequestUtil.get', () => {
  const req = (parts: object) => ({ params: {}, query: {}, body: undefined, ...parts }) as any;

  it('reads params, then body, then query', () => {
    expect(RequestUtil.get(req({ params: { id: 'a' } }), 'id')).toBe('a');
    expect(RequestUtil.get(req({ body: { id: 'b' } }), 'id')).toBe('b');
    expect(RequestUtil.get(req({ query: { id: 'c' } }), 'id')).toBe('c');
  });

  it('accepts the same value named twice', () => {
    expect(RequestUtil.get(req({ params: { id: 'a' }, query: { id: 'a' } }), 'id')).toBe('a');
  });

  it('returns \'\' when sources disagree, the value is not a string, or it is missing', () => {
    expect(RequestUtil.get(req({ params: { id: 'a' }, query: { id: 'b' } }), 'id')).toBe('');
    expect(RequestUtil.get(req({ query: { id: ['a', 'b'] } }), 'id')).toBe('');
    expect(RequestUtil.get(req({}), 'id')).toBe('');
  });
});
