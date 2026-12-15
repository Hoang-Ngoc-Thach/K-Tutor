import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { VisionChatDto } from './vision-chat.dto';

const valid = { imageBase64: 'abc', mimeType: 'image/png', message: '  Cái này dùng thế nào? ', history: [{ role: 'user', text: ' Xin chào ' }] };

describe('VisionChatDto', () => {
  it('trims strings and accepts valid chat', async () => {
    const dto = plainToInstance(VisionChatDto, valid);
    expect(dto.message).toBe('Cái này dùng thế nào?');
    expect(dto.history[0].text).toBe('Xin chào');
    await expect(validate(dto)).resolves.toHaveLength(0);
  });
  it.each([{ ...valid, message: '  ' }, { ...valid, history: [{ role: 'assistant', text: 'Hi' }] }, { ...valid, history: Array(21).fill({ role: 'user', text: 'Hi' }) }])('rejects invalid chat fields', async (value) => {
    await expect(validate(plainToInstance(VisionChatDto, value))).resolves.not.toHaveLength(0);
  });
});
