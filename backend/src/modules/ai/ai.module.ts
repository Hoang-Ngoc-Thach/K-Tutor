import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AiController } from './ai.controller';
import { AiService } from './ai.service';
import { TranslationCache } from './entities/translation-cache.entity';
import { GeminiService } from './gemini.service';

@Module({
  imports: [TypeOrmModule.forFeature([TranslationCache])],
  controllers: [AiController],
  providers: [GeminiService, AiService],
  exports: [GeminiService, AiService],
})
export class AiModule {}
