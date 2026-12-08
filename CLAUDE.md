# CLAUDE.md

## Workflow: every fix ends in a pull request to `dev`

- Whenever a request leads to a change (a bug fix, a security fix, a config fix, anything
  committed), open a pull request into **`dev`** without waiting to be asked. Title it as a
  conventional commit, e.g. `fix(api): ...`, `fix(stack): ...`.
- If there is nothing to fix (the problem is already fixed, it is not a problem, or it can only
  be fixed on the server by hand), do **not** open a pull request; say why instead.
- Fill in `.github/pull-request-template.md`: list what changed and why. Drop `closes #...` when
  there is no issue.
- Commit messages follow the repo's style: `type(scope): what changed`, body explains why.

## Layout

Yarn 4 workspaces + turbo, Node >= 24.22.1:

- `fictadvisor-api/` — NestJS 11 + Prisma 7 (Postgres), Express 5. Modules in `src/modules/*/v2`.
- `fictadvisor-web/` — Next.js frontend (deployed on Vercel).
- `utils/` — `@fictadvisor/utils`: shared DTOs, enums, `PERMISSION`. **Build it (`tsc` in
  `utils/`) before API tests or type checks**, otherwise `@fictadvisor/utils/*` does not resolve.
- `monitoring/` — Grafana, Prometheus, backup check (`backup-check/`), synced to the prod host
  by the `deploy-monitoring` workflow.
- `docker-compose.yml` / `stack.yml` — mirror of the prod host's setup. The host's
  `~/deployment/docker-compose.yml` is maintained by hand: a compose change in the repo does not
  reach prod by itself, so say what has to be done on the host.

## Checks (from `fictadvisor-api/`)

```bash
npx prisma generate --schema prisma/schema.prisma && node prisma/compile-client.js
npx tsc --noEmit -p tsconfig.build.json
npx eslint .
NODE_ENV=testing npx dotenv -e .testing.env -- npx jest -c jest.unit.config.json
```

Integration tests need Postgres at `localhost:5432` (user/password `postgres`, see
`.testing.env`): `prisma migrate deploy`, then `ts-node prisma/seed.ts`, then
`jest -c jest.integration.config.json -i`. They expect a freshly seeded database; re-running
them on a used one makes `poll.service.ispec.ts` fail.

## Things to know before changing the API

- Endpoints are protected with `@ApiEndpoint({ permissions, guards })`. `PermissionGuard` fills
  `$groupId` / `$userId` / ... from the request via `RequestUtil.get`: route params, then body,
  then query, and denies the request if they disagree. Keep it that way — reading the query
  first let callers choose which id was checked.
- Every user holds `users.<own id>.*`, so anything under `users.$userId` is open to the user
  themselves.
- Server errors (5xx) are posted to a Telegram channel by `HttpExceptionFilter`; client errors
  (4xx, including body-parser 413s) must not be.
