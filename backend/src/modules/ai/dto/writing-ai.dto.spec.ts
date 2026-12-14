import 'reflect-metadata';
import { BadRequestException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { GradeWritingDto, OcrWritingDto } from './writing-ai.dto';

describe('Writing AI DTOs', () => {
  it('accepts valid grading input', async () => {
    const dto = plainToInstance(GradeWritingDto, { questionNumber: 53, promptText: 'Prompt', answerText: 'Answer' });
    expect(await validate(dto)).toHaveLength(0);
  });

  it.each([51, 52])('accepts short-answer writing question %i', async (questionNumber) => {
    const dto = plainToInstance(GradeWritingDto, { questionNumber, promptText: 'Prompt', answerText: '(ㄱ) 첫 답\n(ㄴ) 둘째 답' });
    expect(await validate(dto)).toHaveLength(0);
  });

  it('rejects unsupported question numbers and oversized answers', async () => {
    const dto = plainToInstance(GradeWritingDto, { questionNumber: 55, promptText: 'Prompt', answerText: 'x'.repeat(3001) });
    expect(await validate(dto)).not.toHaveLength(0);
  });

  it('rejects whitespace-only prompt and answer text after trimming', async () => {
    const dto = plainToInstance(GradeWritingDto, { questionNumber: 53, promptText: '  \n ', answerText: '\t ' });
    const errors = await validate(dto);
    expect(errors.map((error) => error.property)).toEqual(expect.arrayContaining(['promptText', 'answerText']));
  });

  it('transforms multipart OCR fields and validates bounds', async () => {
    const dto = plainToInstance(OcrWritingDto, { rows: '12', corners: '[[0,0],[10,0],[10,10],[0,10]]', rotationDeg: '90', tiltDeg: '2' });
    expect(await validate(dto)).toHaveLength(0);
    expect(dto.rows).toBe(12);
  });

  it.each(['not-json', '[[0,0],[10,0],[10,10]]', '[[0,0],[10,0],[10,"x"],[0,10]]'])('rejects malformed OCR corners: %s', (corners) => {
    expect(() => plainToInstance(OcrWritingDto, { rows: '12', corners, rotationDeg: '90', tiltDeg: '2' })).toThrow(BadRequestException);
    try {
      plainToInstance(OcrWritingDto, { rows: '12', corners, rotationDeg: '90', tiltDeg: '2' });
    } catch (error) {
      expect(error).toBeInstanceOf(BadRequestException);
      expect(error.getResponse()).toMatchObject({ message: 'INVALID_CORNERS' });
    }
  });
});
