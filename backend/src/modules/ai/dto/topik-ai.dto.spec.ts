import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { OcrTopikQuestionDto } from './ocr-topik-question.dto';
import { ParseTopikTextDto } from './parse-topik-text.dto';

describe('TOPIK AI DTOs', () => {
  it('accepts valid OCR and text payloads', async () => {
    const ocr = plainToInstance(OcrTopikQuestionDto, {
      imageBase64: 'abc', mimeType: 'image/png', mode: 'single', defaultSection: 'reading',
    });
    expect(await validate(ocr)).toHaveLength(0);
    const text = plainToInstance(ParseTopikTextDto, { text: '  1. ①  2. ②  ' });
    expect(await validate(text)).toHaveLength(0);
    expect(text.text).toBe('1. ①  2. ②');
  });

  it('rejects missing, invalid and oversized values', async () => {
    const invalidOcr = plainToInstance(OcrTopikQuestionDto, {
      imageBase64: '', mimeType: 'image/gif', mode: 'other', defaultSection: 'writing',
    });
    expect((await validate(invalidOcr)).length).toBeGreaterThan(0);
    expect((await validate(plainToInstance(ParseTopikTextDto, { text: '   ' }))).length).toBeGreaterThan(0);
  });
});
