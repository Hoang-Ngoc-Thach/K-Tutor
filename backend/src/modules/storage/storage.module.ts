import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { resolve } from 'path';
import { STORAGE_DRIVER } from './storage.constants';
import { LocalStorageDriver } from './drivers/local-storage.driver';
import { AdminUploadsController } from './admin-uploads.controller';
import { StorageService } from './storage.service';

@Module({
  controllers: [AdminUploadsController],
  providers: [
    {
      provide: STORAGE_DRIVER,
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const port = configService.get<string>('PORT') || '3000';
        const configuredBaseUrl =
          configService.get<string>('PUBLIC_BASE_URL')?.trim() ||
          `http://localhost:${port}`;

        let publicBaseUrl: URL;
        try {
          publicBaseUrl = new URL(configuredBaseUrl);
        } catch {
          throw new Error(
            'PUBLIC_BASE_URL must be an absolute HTTP or HTTPS URL',
          );
        }
        if (
          !['http:', 'https:'].includes(publicBaseUrl.protocol) ||
          publicBaseUrl.username ||
          publicBaseUrl.password ||
          publicBaseUrl.search ||
          publicBaseUrl.hash ||
          publicBaseUrl.pathname !== '/'
        ) {
          throw new Error(
            'PUBLIC_BASE_URL must be an absolute HTTP or HTTPS origin without credentials, query, or fragment',
          );
        }

        return new LocalStorageDriver(
          resolve(__dirname, '..', '..', '..', 'uploads'),
          configuredBaseUrl.replace(/\/+$/, ''),
        );
      },
    },
    StorageService,
  ],
  exports: [StorageService],
})
export class StorageModule {}
