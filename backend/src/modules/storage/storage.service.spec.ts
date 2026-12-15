import { StorageService } from './storage.service';
import { StorageDriver } from './storage-driver.interface';

describe('StorageService', () => {
  it.each([
    ['ktutor/images/123e4567-e89b-42d3-a456-426614174000', 'image'],
    ['ktutor/audio/123e4567-e89b-42d3-a456-426614174000', 'audio'],
  ] as const)('does not send a legacy %s to the local driver', async (publicId, kind) => {
    const driver = { delete: jest.fn() } as unknown as StorageDriver;
    const service = new StorageService(driver);

    await expect(service.delete(publicId, kind)).resolves.toBeUndefined();
    expect(driver.delete).not.toHaveBeenCalled();
  });
});
