import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { GradeWritingDto, OcrWritingDto } from './writing-ai.dto';

describe('Writing AI DTOs', () => {
  it('accepts valid grading input', async () => {
    const dto = plainToInstance(GradeWritingDto, { questionNumber: 53, promptText: 'Prompt', answerText: 'Answer' });
    expect(await validate(dto)).toHaveLength(0);
  });

  it('rejects unsupported question numbers and oversized answers', async () => {
    const dto = plainToInstance(GradeWritingDto, { questionNumber: 52, promptText: 'Prompt', answerText: 'x'.repeat(3001) });
    expect(await validate(dto)).not.toHaveLength(0);
  });

  it('transforms multipart OCR fields and validates bounds', async () => {
    const dto = plainToInstance(OcrWritingDto, { rows: '12', corners: '[[0,0],[10,0],[10,10],[0,10]]', rotationDeg: '90', tiltDeg: '2' });
    expect(await validate(dto)).toHaveLength(0);
    expect(dto.rows).toBe(12);
  });
});
