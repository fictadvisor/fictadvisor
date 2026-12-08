import { Request } from 'express';

export class RequestUtil {
  /**
   * Reads a named value (groupId, userId, disciplineTeacherId, ...) that may come from the
   * route, the body or the query string. The PermissionGuard builds the permission it checks
   * from this, so it must be the value the handler acts on.
   *
   * It used to return the first of query ?? params ?? body. The query string came first,
   * so `PATCH /v2/groups/<other group>/verify/<user>?groupId=<own group>` was checked
   * against the caller's own group while the handler changed the other one, and a
   * `?groupId=` overrode the group the GroupBy* guards had derived into req.params. Every
   * user holds `users.<own id>.*`, so `?userId=<own id>` opened the users.$userId routes too.
   *
   * Now route params come first (they are what handlers read, and where the GroupBy*
   * guards write), and a request that names the value more than once with different
   * values, or as a non-string (`?groupId=a&groupId=b`), resolves to '' -- which the
   * PermissionGuard rejects -- instead of picking one of them.
   */
  static get (req: Request, value: string): string {
    // Express 5 leaves req.body undefined on bodyless requests (GET), where Express 4 used
    // {}, so every source is optional-chained.
    const candidates = [req.params?.[value], req.body?.[value], req.query?.[value]]
      .filter((candidate) => candidate !== undefined && candidate !== null && candidate !== '');

    if (candidates.length === 0) return '';
    if (candidates.some((candidate) => typeof candidate !== 'string')) return '';
    if (candidates.some((candidate) => candidate !== candidates[0])) return '';
    return candidates[0] as string;
  }
}
