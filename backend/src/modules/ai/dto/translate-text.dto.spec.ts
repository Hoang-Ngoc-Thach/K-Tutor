import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { TranslateTextDto } from './translate-text.dto';

describe('TranslateTextDto', () => {
  it('accepts and trims valid text', async () => {
    const dto = plainToInstance(TranslateTextDto, { text: '  안녕하세요  ' });
    expect(dto.text).toBe('안녕하세요');
    await expect(validate(dto)).resolves.toHaveLength(0);
  });

  it.each([
    ['empty', ''],
    ['null', null],
    ['over 200 characters', '가'.repeat(201)],
  ])('rejects %s text', async (_label, text) => {
    const dto = plainToInstance(TranslateTextDto, { text });
    await expect(validate(dto)).resolves.not.toHaveLength(0);
  });
});
