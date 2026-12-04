import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { ResponseMessage } from '../../decorator/customize';
import { JwtAuthGuard } from '../auth/guard/jwt-auth.guard';
import { RolesGuard } from '../auth/guard/roles.guard';
import { Roles } from '../../decorator/roles.decorator';
import { UserRole } from '../users/entities/user.entity';
import { AiService } from './ai.service';
import { TranslateTextDto } from './dto/translate-text.dto';
import { OcrTopikQuestionDto } from './dto/ocr-topik-question.dto';
import { ParseTopikTextDto } from './dto/parse-topik-text.dto';

@Controller('ai')
@UseGuards(JwtAuthGuard)
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Post('translate')
  @ResponseMessage('Translate text successfully')
  translateText(@Body() dto: TranslateTextDto) {
    return this.aiService.translateText(dto.text);
  }

  @Post('topik/ocr-question')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  @ResponseMessage('Scan TOPIK questions successfully')
  ocrTopikQuestion(@Body() dto: OcrTopikQuestionDto) {
    return this.aiService.ocrTopikQuestion(dto);
  }

  @Post('topik/parse-answers')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  @ResponseMessage('Parse TOPIK answers successfully')
  parseTopikAnswers(@Body() dto: ParseTopikTextDto) {
    return this.aiService.parseTopikAnswers(dto.text);
  }

  @Post('topik/parse-scripts')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  @ResponseMessage('Parse TOPIK scripts successfully')
  parseTopikScripts(@Body() dto: ParseTopikTextDto) {
    return this.aiService.parseTopikScripts(dto.text);
  }
}
