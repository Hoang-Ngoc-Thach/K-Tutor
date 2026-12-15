import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { MarkNotificationReadDto } from './mark-notification-read.dto';

describe('MarkNotificationReadDto', () => {
  it('accepts an optional supported reaction', async () => {
    await expect(validate(plainToInstance(MarkNotificationReadDto, { reaction: '❤️' }))).resolves.toHaveLength(0);
    await expect(validate(plainToInstance(MarkNotificationReadDto, {}))).resolves.toHaveLength(0);
  });
  it('rejects unsupported reactions', async () => {
    await expect(validate(plainToInstance(MarkNotificationReadDto, { reaction: '🔥🔥🔥🔥🔥🔥🔥🔥🔥🔥🔥' }))).resolves.not.toHaveLength(0);
    await expect(validate(plainToInstance(MarkNotificationReadDto, { reaction: '😅' }))).resolves.not.toHaveLength(0);
  });
});
