import { DisciplineTeacherService } from '../../src/modules/teacher/v2/discipline-teacher.service';
import { DateService } from '../../src/modules/date/v2/date.service';
import { WrongTimeException } from '../../src/common/exceptions/wrong-time.exception';

const DAY = 1000 * 60 * 60 * 24;
const fromNow = (days: number) => new Date(Date.now() + days * DAY);

// The borders of a semester's poll are rows an admin adds and can delete, so a
// missing one has to read as "the poll is not open", not as a server error.
describe('poll borders', () => {
  const build = (dateVars: Record<string, Date>, endDate = fromNow(30)) => {
    const prisma = {
      semesterDate: {
        findFirst: async () => ({ year: 2026, semester: 1, startDate: fromNow(-90), endDate }),
      },
      dateVar: {
        findFirst: async ({ where: { name } }: { where: { name: string } }) =>
          dateVars[name] ? { name, date: dateVars[name] } : null,
      },
    };
    const service = Object.create(DisciplineTeacherService.prototype);
    service.dateService = new DateService(prisma as any);
    return service as DisciplineTeacherService;
  };

  it.each([
    ['both borders are missing', {}],
    ['only the start is set', { START_POLL_2025_2: fromNow(-1) }],
    ['only the end is set', { END_POLL_2025_2: fromNow(1) }],
  ])('should reject with WrongTimeException when %s', async (_, dateVars) => {
    await expect(build(dateVars as Record<string, Date>).checkSendingTime())
      .rejects.toBeInstanceOf(WrongTimeException);
  });

  it('should use the previous semester while the current one is running', async () => {
    const service = build({ START_POLL_2025_2: fromNow(-1), END_POLL_2025_2: fromNow(1) });
    await expect(service.checkSendingTime()).resolves.toBeUndefined();
  });

  it('should use the current semester once it is finished', async () => {
    const service = build({ START_POLL_2026_1: fromNow(-1), END_POLL_2026_1: fromNow(1) }, fromNow(-2));
    await expect(service.checkSendingTime()).resolves.toBeUndefined();
  });

  it('should reject once the poll has closed', async () => {
    const service = build({ START_POLL_2025_2: fromNow(-3), END_POLL_2025_2: fromNow(-1) });
    await expect(service.checkSendingTime()).rejects.toBeInstanceOf(WrongTimeException);
  });
});
