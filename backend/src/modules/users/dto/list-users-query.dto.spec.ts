import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ListUsersQueryDto } from './list-users-query.dto';

describe('ListUsersQueryDto inactivity filters', () => {
  it('transforms valid inactive day filters and neverLoggedIn', async () => {
    const dto = plainToInstance(ListUsersQueryDto, {
      minInactiveDays: '7',
      exactInactiveDays: '0',
      neverLoggedIn: 'false',
    });
    expect(dto.minInactiveDays).toBe(7);
    expect(dto.exactInactiveDays).toBe(0);
    expect(dto.neverLoggedIn).toBe(false);
    await expect(validate(dto)).resolves.toHaveLength(0);
  });

  it.each([
    { minInactiveDays: '-1' },
    { minInactiveDays: '1.5' },
    { exactInactiveDays: '-1' },
    { exactInactiveDays: 'NaN' },
    { neverLoggedIn: 'sometimes' },
  ])('rejects invalid inactivity filters', async (value) => {
    await expect(validate(plainToInstance(ListUsersQueryDto, value))).resolves.not.toHaveLength(0);
  });
});
