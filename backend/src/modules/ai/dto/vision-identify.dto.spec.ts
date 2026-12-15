import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { VisionIdentifyDto } from './vision-identify.dto';

describe('VisionIdentifyDto', () => {
  it('accepts supported image payload', async () => {
    await expect(validate(plainToInstance(VisionIdentifyDto, { imageBase64: 'abc', mimeType: 'image/jpeg' }))).resolves.toHaveLength(0);
  });
  it.each([{ imageBase64: '', mimeType: 'image/jpeg' }, { imageBase64: 'abc', mimeType: 'image/gif' }])('rejects invalid image payload', async (value) => {
    await expect(validate(plainToInstance(VisionIdentifyDto, value))).resolves.not.toHaveLength(0);
  });
});
