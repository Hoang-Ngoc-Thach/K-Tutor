import { BadGatewayException, BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TranslationCache } from './entities/translation-cache.entity';
import { GeminiService } from './gemini.service';
import { OcrTopikQuestionDto } from './dto/ocr-topik-question.dto';
import { GradeWritingDto, OcrWritingDto } from './dto/writing-ai.dto';
import { VisionIdentifyDto } from './dto/vision-identify.dto';
import { VisionChatDto } from './dto/vision-chat.dto';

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

  async identifyVision(dto: VisionIdentifyDto) {
    const mimeType = this.normalizeImageMimeType(dto.mimeType);
    const generated = await this.geminiService.generateJsonWithParts([
      { text: 'Identify the main visible object in the cropped image for a Vietnamese learner of Korean. Return JSON with string fields wordKo (most accurate Korean noun), pronunciation (Hangul reading or useful romanization), meaningVi (short natural Vietnamese meaning), partOfSpeech, exampleKo (one short natural Korean sentence), exampleVi, descriptionVi (brief description of visible image), and suggestedQuestions (array of 3 or 4 short Vietnamese questions). If uncertain, choose the most likely common object and do not invent details.' },
      { inlineData: { mimeType, data: dto.imageBase64 } },
    ]);
    try {
      const result = {
        wordKo: this.stringField(generated.wordKo, true),
        pronunciation: this.stringField(generated.pronunciation),
        meaningVi: this.stringField(generated.meaningVi, true),
        partOfSpeech: this.stringField(generated.partOfSpeech),
        exampleKo: this.stringField(generated.exampleKo, true),
        exampleVi: this.stringField(generated.exampleVi, true),
        descriptionVi: this.stringField(generated.descriptionVi, true),
        suggestedQuestions: Array.isArray(generated.suggestedQuestions) ? generated.suggestedQuestions.filter((item): item is string => typeof item === 'string' && !!item.trim()).slice(0, 4) : [],
      };
      if (!result.wordKo || !result.meaningVi || !result.exampleKo || !result.exampleVi || !result.descriptionVi || result.suggestedQuestions.length < 3) throw new Error();
      return result;
    } catch {
      throw new BadGatewayException('AI_SERVICE_FAILED');
    }
  }

  async chatVision(dto: VisionChatDto) {
    const mimeType = this.normalizeImageMimeType(dto.mimeType);
    const imageContext = 'Use the attached cropped image as context and answer only the learner’s current question directly in concise, natural Vietnamese. Keep the reply to 1–3 short sentences unless the learner explicitly asks for a detailed explanation. Do not add an unsolicited grammar lesson, long examples, or lists of other objects. If a requested detail is not clearly visible in the image, say plainly that it is not clear; never guess or invent. Set relatedWords to an empty array for ordinary questions. Include relatedWords only when the current question explicitly asks about a Korean word, translation, or what the pictured object is called in Korean; then include at most 3 directly relevant words. Return JSON with exactly the contract fields: reply (string) and relatedWords (array of objects with wordKo, pronunciation as a string or null, and meaningVi). Keep the image as context for the conversation.';
    const firstUserTurn = dto.history[0]?.role === 'user' ? dto.history[0].text : '';
    const contents = [
      { role: 'user' as const, parts: [{ text: `${imageContext}${firstUserTurn ? `\nLearner: ${firstUserTurn}` : ''}` }, { inlineData: { mimeType, data: dto.imageBase64 } }] },
      ...dto.history.slice(firstUserTurn ? 1 : 0).map((turn) => ({ role: turn.role, parts: [{ text: turn.text }] })),
      { role: 'user' as const, parts: [{ text: dto.message }] },
    ];
    const generated = await this.geminiService.generateJsonWithContents(contents);
    if (typeof generated.reply !== 'string' || !generated.reply.trim() || !Array.isArray(generated.relatedWords)) throw new BadGatewayException('AI_SERVICE_FAILED');
    const relatedWords = generated.relatedWords.slice(0, 3).map((item: any) => {
      if (!item || typeof item.wordKo !== 'string' || !item.wordKo.trim() || typeof item.meaningVi !== 'string' || !item.meaningVi.trim() || (item.pronunciation !== null && typeof item.pronunciation !== 'string')) throw new BadGatewayException('AI_SERVICE_FAILED');
      return { wordKo: item.wordKo.trim(), pronunciation: item.pronunciation?.trim() || null, meaningVi: item.meaningVi.trim() };
    });
    return { reply: generated.reply.trim(), relatedWords };
  }

  private normalizeImageMimeType(mimeType: string) {
    const normalized = mimeType.toLowerCase() === 'image/jpg' ? 'image/jpeg' : mimeType.toLowerCase();
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(normalized)) throw new BadRequestException('UNSUPPORTED_FILE_TYPE');
    return normalized;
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

  async gradeWriting(dto: GradeWritingDto) {
    const question53 = dto.questionNumber === 53;
    const maxScore = question53 ? 30 : 50;
    const generated = await this.geminiService.generateJsonWithParts([{ text: `Grade this TOPIK II Writing question ${dto.questionNumber}. Prompt: ${dto.promptText}\nCandidate answer: ${dto.answerText}\n${dto.gradingCriteria ? `Admin grading criteria: ${dto.gradingCriteria}\n` : ''}${dto.modelEssay ? `Admin reference essay (use as content/style reference, do not require exact wording): ${dto.modelEssay}\n` : ''}Use the official style rubric. ${question53 ? 'Question 53 (30 points): content 7, task fulfillment 7, language use 16.' : 'Question 54 (50 points): content 12, task fulfillment 12, language use 26.'} Return JSON only: {"score":number,"criteria":[{"name":string,"score":number,"maxScore":number,"commentVi":string}],"corrections":[{"original":string,"corrected":string,"explanationVi":string}],"modelEssay":string,"overallFeedbackVi":string}. Vietnamese comments, Korean correction and essay. Keep total score between 0 and ${maxScore}.` }]);
    if (
      !Array.isArray(generated.criteria) ||
      !generated.criteria.every((item: any) => item && typeof item === 'object' && typeof item.name === 'string' && typeof item.score === 'number' && Number.isFinite(item.score) && typeof item.maxScore === 'number' && Number.isFinite(item.maxScore) && typeof item.commentVi === 'string') ||
      !Array.isArray(generated.corrections) ||
      !generated.corrections.every((item: any) => item && typeof item === 'object' && typeof item.original === 'string' && typeof item.corrected === 'string' && typeof item.explanationVi === 'string') ||
      typeof generated.modelEssay !== 'string'
    ) throw new BadGatewayException('AI_SERVICE_FAILED');
    return { score: Math.max(0, Math.min(maxScore, Number(generated.score) || 0)), maxScore, criteria: generated.criteria, corrections: generated.corrections, modelEssay: generated.modelEssay, overallFeedbackVi: String(generated.overallFeedbackVi ?? '') };
  }

  async ocrWriting(dto: OcrWritingDto, file: Express.Multer.File) {
    const serviceUrl = (process.env.AI_SERVICE_URL || 'http://127.0.0.1:8001').replace(/\/$/, '');
    const mimeType = file.mimetype?.toLowerCase() === 'image/jpg' ? 'image/jpeg' : file.mimetype || 'image/jpeg';
    const form = new FormData();
    form.append('image', new Blob([new Uint8Array(file.buffer)], { type: mimeType }), file.originalname || 'writing.jpg');
    form.append('corners', JSON.stringify(dto.corners));
    form.append('rows', String(dto.rows));
    form.append('cols', String(dto.cols ?? 25));
    form.append('rotationDeg', String(dto.rotationDeg));
    form.append('tiltDeg', String(dto.tiltDeg));
    let response: Response;
    try {
      response = await fetch(`${serviceUrl}/ocr/wongoji`, { method: 'POST', body: form, signal: AbortSignal.timeout(120000) });
    } catch {
      throw new ServiceUnavailableException('AI_OCR_UNAVAILABLE');
    }
    const result = await response.json().catch(() => null);
    if (!response.ok) {
      if (response.status === 503 && result?.detail === 'OCR_MODEL_UNAVAILABLE') {
        throw new ServiceUnavailableException('OCR_MODEL_UNAVAILABLE');
      }
      throw new ServiceUnavailableException('AI_OCR_UNAVAILABLE');
    }
    return { rows: result.rows, confidences: result.confidences, flags: result.flags, alignWarning: result.alignWarning, elapsedMs: result.elapsedMs };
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
