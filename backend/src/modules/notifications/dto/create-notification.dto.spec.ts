import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateNotificationDto } from './create-notification.dto';

describe('CreateNotificationDto', () => {
  it('trims valid text and accepts optional learner id', async () => {
    const dto = plainToInstance(CreateNotificationDto, { title: '  Học thôi  ', body: '  Cùng ôn bài nhé! ', userId: '9a6c4db9-7415-45da-81bd-6119c9707730' });
    expect(dto.title).toBe('Học thôi');
    expect(dto.body).toBe('Cùng ôn bài nhé!');
    await expect(validate(dto)).resolves.toHaveLength(0);
  });
  it('accepts a list of learner ids', async () => {
    const dto = plainToInstance(CreateNotificationDto, {
      title: 'Thông báo',
      body: 'Nội dung',
      userIds: ['9a6c4db9-7415-45da-81bd-6119c9707730', '1c78d21e-dff5-4720-97c3-963ece201ea1'],
    });
    await expect(validate(dto)).resolves.toHaveLength(0);
  });
  it.each([{ title: ' ', body: 'Nội dung' }, { title: 'A'.repeat(121), body: 'Nội dung' }, { title: 'Tiêu đề', body: 'B'.repeat(501) }, { title: 'Tiêu đề', body: 'Nội dung', userId: 'not-a-uuid' }])('rejects invalid notification payload', async (value) => {
    await expect(validate(plainToInstance(CreateNotificationDto, value))).resolves.not.toHaveLength(0);
  });
  it.each([
    { userIds: [] },
    { userIds: ['not-a-uuid'] },
    { userIds: ['9a6c4db9-7415-45da-81bd-6119c9707730', '9a6c4db9-7415-45da-81bd-6119c9707730'] },
  ])('rejects invalid user id lists', async ({ userIds }) => {
    await expect(validate(plainToInstance(CreateNotificationDto, { title: 'Tiêu đề', body: 'Nội dung', userIds }))).resolves.not.toHaveLength(0);
  });

  it('accepts supported notification channels', async () => {
    const dto = plainToInstance(CreateNotificationDto, { title: 'Tiêu đề', body: 'Nội dung', channels: ['in_app', 'email'] });
    await expect(validate(dto)).resolves.toHaveLength(0);
  });

  it.each([{ channels: [] }, { channels: ['sms'] }, { channels: ['email', 'email'] }])('rejects invalid notification channels', async ({ channels }) => {
    const dto = plainToInstance(CreateNotificationDto, { title: 'Tiêu đề', body: 'Nội dung', channels });
    await expect(validate(dto)).resolves.not.toHaveLength(0);
  });
});
