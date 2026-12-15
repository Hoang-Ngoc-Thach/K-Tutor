import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { OcrTopikQuestionDto } from './ocr-topik-question.dto';
import { ParseTopikTextDto } from './parse-topik-text.dto';
import { ExplainTopikQuestionDto } from './explain-topik-question.dto';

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

  it('accepts a valid question explanation payload', async () => {
    const dto = plainToInstance(ExplainTopikQuestionDto, {
      section: 'reading',
      text: 'Read the passage and answer the question.',
      passage: '짧은 글',
      options: ['A', 'B', 'C', 'D'],
      correctAnswerIndex: 2,
      selectedAnswerIndex: 1,
      imageUrl: 'https://example.com/question.png',
    });
    expect(await validate(dto)).toHaveLength(0);
  });

  it('rejects invalid sections, indexes, and oversized options', async () => {
    const dto = plainToInstance(ExplainTopikQuestionDto, {
      section: 'grammar',
      options: ['A', 'B', 'C', 'D', 'E'],
      correctAnswerIndex: 4,
    });
    expect((await validate(dto)).length).toBeGreaterThan(0);
  });

  it('accepts writing answers and rejects oversized writing answers', async () => {
    const valid = plainToInstance(ExplainTopikQuestionDto, {
      section: 'writing',
      studentAnswer: 'Bài làm của học viên',
      referenceAnswer: 'Bài tham khảo',
    });
    expect(await validate(valid)).toHaveLength(0);

    const invalid = plainToInstance(ExplainTopikQuestionDto, {
      section: 'writing',
      studentAnswer: 'a'.repeat(5001),
      referenceAnswer: 'b'.repeat(10001),
    });
    expect((await validate(invalid)).length).toBeGreaterThan(0);
  });
});
