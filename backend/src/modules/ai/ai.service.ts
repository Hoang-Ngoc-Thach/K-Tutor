import { BadGatewayException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TranslationCache } from './entities/translation-cache.entity';
import { GeminiService } from './gemini.service';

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
