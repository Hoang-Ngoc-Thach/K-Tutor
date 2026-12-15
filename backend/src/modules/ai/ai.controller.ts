import { BadRequestException, Body, Controller, Post, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ResponseMessage } from '../../decorator/customize';
import { JwtAuthGuard } from '../auth/guard/jwt-auth.guard';
import { RolesGuard } from '../auth/guard/roles.guard';
import { Roles } from '../../decorator/roles.decorator';
import { UserRole } from '../users/entities/user.entity';
import { AiService } from './ai.service';
import { TranslateTextDto } from './dto/translate-text.dto';
import { OcrTopikQuestionDto } from './dto/ocr-topik-question.dto';
import { ParseTopikTextDto } from './dto/parse-topik-text.dto';
import { GradeWritingDto, OcrWritingDto } from './dto/writing-ai.dto';
import { ExplainTopikQuestionDto } from './dto/explain-topik-question.dto';
import { VisionIdentifyDto } from './dto/vision-identify.dto';
import { VisionChatDto } from './dto/vision-chat.dto';

@Controller('ai')
@UseGuards(JwtAuthGuard)
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Post('translate')
  @ResponseMessage('Translate text successfully')
  translateText(@Body() dto: TranslateTextDto) {
    return this.aiService.translateText(dto.text);
  }

  @Post('topik/explain-question')
  @UseGuards(JwtAuthGuard)
  @ResponseMessage('Explain TOPIK question successfully')
  explainTopikQuestion(@Body() dto: ExplainTopikQuestionDto) {
    return this.aiService.explainTopikQuestion(dto);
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
    return this.aiService.parseTopikAnswers(dto);
  }

  @Post('topik/parse-scripts')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  @ResponseMessage('Parse TOPIK scripts successfully')
  parseTopikScripts(@Body() dto: ParseTopikTextDto) {
    return this.aiService.parseTopikScripts(dto);
  }

  @Post('topik/grade-writing')
  @ResponseMessage('Grade TOPIK writing successfully')
  gradeWriting(@Body() dto: GradeWritingDto) {
    return this.aiService.gradeWriting(dto);
  }

  @Post('vision/identify')
  @ResponseMessage('Identify object successfully')
  identifyVision(@Body() dto: VisionIdentifyDto) {
    return this.aiService.identifyVision(dto);
  }

  @Post('vision/chat')
  @ResponseMessage('Answer about image successfully')
  chatVision(@Body() dto: VisionChatDto) {
    return this.aiService.chatVision(dto);
  }

  @Post('topik/ocr-writing')
  @UseInterceptors(FileInterceptor('image', { limits: { fileSize: 10 * 1024 * 1024 } }))
  @ResponseMessage('Recognize handwritten TOPIK writing successfully')
  ocrWriting(@UploadedFile() file: Express.Multer.File, @Body() dto: OcrWritingDto) {
    if (!file) throw new BadRequestException('FILE_REQUIRED');
    if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(file.mimetype?.toLowerCase())) {
      throw new BadRequestException('UNSUPPORTED_FILE_TYPE');
    }
    return this.aiService.ocrWriting(dto, file);
  }
}
