import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { ResponseMessage } from '../../decorator/customize';
import { JwtAuthGuard } from '../auth/guard/jwt-auth.guard';
import { AiService } from './ai.service';
import { TranslateTextDto } from './dto/translate-text.dto';

@Controller('ai')
@UseGuards(JwtAuthGuard)
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Post('translate')
  @ResponseMessage('Translate text successfully')
  translateText(@Body() dto: TranslateTextDto) {
    return this.aiService.translateText(dto.text);
  }
}
