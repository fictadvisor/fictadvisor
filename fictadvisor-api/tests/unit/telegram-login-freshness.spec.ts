import { createHash, createHmac } from 'crypto';
import { AuthService } from '../../src/modules/auth/v2/auth.service';
import { InvalidTelegramCredentialsException } from '../../src/common/exceptions/invalid-telegram-credentials.exception';

// The login widget's payload is signed with the bot token but was never checked for age,
// so a captured payload (from logs, a proxy, a shared device) logged in for ever.
const BOT_TOKEN = '123:test-bot-token';

const sign = (data: Record<string, unknown>) => {
  const str = Object.keys(data).sort().map((key) => `${key}=${data[key]}`).join('\n');
  const secret = createHash('sha256').update(BOT_TOKEN).digest();
  return { ...data, hash: createHmac('sha256', secret).update(str).digest('hex') };
};

const payload = (ageSeconds: number) => sign({
  auth_date: Math.floor(Date.now() / 1000) - ageSeconds,
  first_name: 'Test',
  id: 42,
  username: 'test',
}) as any;

describe('AuthService.loginTelegram', () => {
  const user = { id: 'user-1', username: 'test' };
  const userRepository = { findOne: jest.fn(async () => user) };
  const jwtService = { sign: jest.fn(() => 'jwt') };
  const service = new AuthService(
    null, jwtService as any, { jwtRefreshTtl: '7d' } as any, { botToken: BOT_TOKEN } as any,
    null, userRepository as any, null, null, null, null, null,
  );

  it('logs in with a fresh, correctly signed payload', async () => {
    await expect(service.loginTelegram(payload(60))).resolves.toEqual({ accessToken: 'jwt', refreshToken: 'jwt' });
  });

  it('rejects a correctly signed payload older than a day', async () => {
    await expect(service.loginTelegram(payload(25 * 60 * 60))).rejects.toThrow(InvalidTelegramCredentialsException);
  });

  it('rejects a tampered payload', async () => {
    await expect(service.loginTelegram({ ...payload(60), id: 43 })).rejects.toThrow(InvalidTelegramCredentialsException);
    await expect(service.loginTelegram({ ...payload(60), hash: 'short' })).rejects.toThrow(InvalidTelegramCredentialsException);
  });
});
