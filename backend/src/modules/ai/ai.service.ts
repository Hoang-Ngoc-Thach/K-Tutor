import { BadGatewayException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TranslationCache } from './entities/translation-cache.entity';
import { GeminiService } from './gemini.service';
import { OcrTopikQuestionDto } from './dto/ocr-topik-question.dto';

@Injectable()
export class AiService {
  constructor(
    @InjectRepository(TranslationCache)
    private readonly cacheRepository: Repository<TranslationCache>,
    private readonly geminiService: GeminiService,
  ) {}

  async translateText(input: string) {
    const text = input.trim();
    const cached = await this.cacheRepository.findOne({ where: { sourceText: text } });
    if (cached) return this.toResponse(text, cached, true);

    const generated = await this.geminiService.generateJson(
      `Translate this Korean text into concise Vietnamese. Return only a JSON object with string fields: meaningVi, partOfSpeech (one of Danh từ, Động từ, Tính từ, Cụm từ, or an appropriate label), pronunciation (Hangul or romanized pronunciation hint when helpful, otherwise empty string), exampleKo (one short natural Korean example), and exampleVi (Vietnamese translation of that example). Korean text: ${JSON.stringify(text)}`,
    );
    let record: Partial<TranslationCache>;
    try {
      record = {
        sourceText: text,
        meaningVi: this.stringField(generated.meaningVi, true),
        partOfSpeech: this.stringField(generated.partOfSpeech),
        pronunciation: this.stringField(generated.pronunciation),
        exampleKo: this.stringField(generated.exampleKo),
        exampleVi: this.stringField(generated.exampleVi),
      };
    } catch {
      throw new BadGatewayException('AI_SERVICE_FAILED');
    }

    if (
      record.meaningVi.length > 500 ||
      (record.partOfSpeech && record.partOfSpeech.length > 80) ||
      (record.pronunciation && record.pronunciation.length > 150) ||
      (record.exampleKo && record.exampleKo.length > 500) ||
      (record.exampleVi && record.exampleVi.length > 500)
    ) {
      throw new BadGatewayException('AI_SERVICE_FAILED');
    }

    try {
      const saved = await this.cacheRepository.save(this.cacheRepository.create(record));
      return this.toResponse(text, saved, false);
    } catch (error) {
      const duplicate = error?.code === 'ER_DUP_ENTRY' || error?.errno === 1062;
      if (!duplicate) throw error;
      const raced = await this.cacheRepository.findOne({ where: { sourceText: text } });
      if (!raced) throw error;
      return this.toResponse(text, raced, true);
    }
  }

  async ocrTopikQuestion(dto: OcrTopikQuestionDto) {
    const generated = await this.geminiService.generateJsonWithParts([
      { text: `Read the TOPIK ${dto.mode === 'page' ? 'exam page' : 'question'} in the attached image. Return JSON {"questions":[{"questionNumber":1,"section":"reading|listening","text":"question text","passage":null,"options":["A","B","C","D"],"category":null,"script":null}]}. Preserve Korean text and the original printed question number when visible; use null when no number is visible. For a full page, return all questions in reading order. If section cannot be determined, use ${dto.defaultSection ?? 'reading'}. Passage/category/script must be strings or null. Options must contain exactly four strings.` },
      { inlineData: { mimeType: dto.mimeType, data: dto.imageBase64 } },
    ]);
    try {
      if (!Array.isArray(generated.questions)) throw new Error();
      const questions = generated.questions.map((question: any) => {
        if (!question || typeof question.text !== 'string' || !question.text.trim()) throw new Error();
        const options = Array.isArray(question.options) ? question.options : [];
        const normalized = options.slice(0, 4).map((option) => typeof option === 'string' ? option.trim() : '');
        while (normalized.length < 4) normalized.push('');
        if (normalized.every((option) => !option)) throw new Error();
        return {
          questionNumber: this.toPositiveInteger(question.questionNumber),
          section: question.section === 'listening' || question.section === 'reading' ? question.section : dto.defaultSection ?? 'reading',
          text: question.text.trim(),
          passage: this.nullableString(question.passage),
          options: normalized,
          category: this.nullableString(question.category),
          script: this.nullableString(question.script),
        };
      });
      if (questions.length === 0) throw new Error();
      return { questions };
    } catch {
      throw new BadGatewayException('AI_SERVICE_FAILED');
    }
  }

  async parseTopikAnswers(text: string) {
    const generated = await this.geminiService.generateJson(`Extract numbered answer keys from this TOPIK answer key text. Return JSON {"answers":[{"questionNumber":1,"answerIndex":0}]}. questionNumber is 1-based and answerIndex maps A/①/1 to 0, B/②/2 to 1, C/③/3 to 2, D/④/4 to 3. Ignore unreadable entries. Text: ${JSON.stringify(text)}`);
    if (!Array.isArray(generated.answers)) throw new BadGatewayException('AI_SERVICE_FAILED');
    return {
      answers: generated.answers
        .map((item: any) => ({
          questionNumber: this.toFiniteNumber(item?.questionNumber),
          answerIndex: this.toFiniteNumber(item?.answerIndex),
        }))
        .filter((item) => Number.isInteger(item.questionNumber) && item.questionNumber >= 1 && Number.isInteger(item.answerIndex) && item.answerIndex >= 0 && item.answerIndex <= 3),
    };
  }

  async parseTopikScripts(text: string) {
    const generated = await this.geminiService.generateJson(`Extract listening transcripts by question number from this TOPIK transcript text. Return JSON {"scripts":[{"questionNumber":1,"script":"..."}]}. questionNumber is 1-based; preserve Korean wording. Text: ${JSON.stringify(text)}`);
    if (!Array.isArray(generated.scripts)) throw new BadGatewayException('AI_SERVICE_FAILED');
    return {
      scripts: generated.scripts
        .map((item: any) => ({
          questionNumber: this.toFiniteNumber(item?.questionNumber),
          script: typeof item?.script === 'string' ? item.script.trim() : '',
        }))
        .filter((item) => Number.isInteger(item.questionNumber) && item.questionNumber >= 1 && item.script),
    };
  }

  private toFiniteNumber(value: unknown): number {
    if (typeof value === 'number') return Number.isFinite(value) ? value : Number.NaN;
    if (typeof value !== 'string') return Number.NaN;
    const trimmed = value.trim();
    if (!trimmed || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(trimmed)) {
      return Number.NaN;
    }
    const number = Number(trimmed);
    return Number.isFinite(number) ? number : Number.NaN;
  }

  private toPositiveInteger(value: unknown): number | null {
    const number = this.toFiniteNumber(value);
    return Number.isInteger(number) && number > 0 ? number : null;
  }

  private nullableString(value: unknown): string | null {
    return typeof value === 'string' && value.trim() ? value.trim() : null;
  }

  private stringField(value: unknown, required = false): string | null {
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (trimmed) return trimmed;
    }
    if (required) throw new Error('Gemini response is missing meaningVi');
    return null;
  }

  private toResponse(text: string, result: TranslationCache, cached: boolean) {
    return {
      text,
      meaningVi: result.meaningVi,
      partOfSpeech: result.partOfSpeech,
      pronunciation: result.pronunciation,
      exampleKo: result.exampleKo,
      exampleVi: result.exampleVi,
      cached,
    };
  }
}
