import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './modules/auth/auth.module';
import { LearningModule } from './modules/learning/learning.module';
import { UsersModule } from './modules/users/users.module';
import { AdminModule } from './modules/admin/admin.module';
import { StudyModule } from './modules/study/study.module';
import { TopikModule } from './modules/topik/topik.module';
import { StorageModule } from './modules/storage/storage.module';
import { PersonalFlashcardsModule } from './modules/personal-flashcards/personal-flashcards.module';
import { AiModule } from './modules/ai/ai.module';
import { RemindersModule } from './modules/reminders/reminders.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        type: 'mysql',
        host: configService.get<string>('DATABASE_HOST'),
        port: Number(configService.get<string>('DATABASE_PORT') ?? 3306),
        username: configService.get<string>('DATABASE_USER'),
        password: configService.get<string>('DATABASE_PASSWORD'),
        database: configService.get<string>('DATABASE_NAME'),
        autoLoadEntities: true,
        synchronize: configService.get<string>('NODE_ENV') !== 'production',
        charset: 'utf8mb4',
      }),
    }),
    AuthModule,
    UsersModule,
    LearningModule,
    AdminModule,
    TopikModule,
    StorageModule,
    StudyModule,
    PersonalFlashcardsModule,
    AiModule,
    RemindersModule,
    NotificationsModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
