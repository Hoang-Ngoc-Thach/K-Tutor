import { BadGatewayException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { readFile } from 'fs/promises';
import { extname, resolve, sep } from 'path';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TranslationCache } from './entities/translation-cache.entity';
import { GeminiService } from './gemini.service';
import { OcrTopikQuestionDto } from './dto/ocr-topik-question.dto';
import { GradeWritingDto, OcrWritingDto } from './dto/writing-ai.dto';
import { ExplainTopikQuestionDto } from './dto/explain-topik-question.dto';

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
      { text: `Read the TOPIK ${dto.mode === 'page' ? 'exam page' : 'question'} in the attached image. Return JSON {"questions":[{"questionNumber":1,"section":"reading|listening|writing","writingType":51,"writingInfo":null,"text":"instruction or shared header","passage":"specific question sentence or reading passage","options":["A","B","C","D"],"category":null,"script":null}]}. Map text ONLY to a shared instruction/header line applying to one or more questions (for example "※ [49~50] 다음을 듣고 물음에 답하십시오. (각 2점)" or "※ [1~2] ..."). Map passage to the specific question sentence or reading passage. Map options to the four answer choices in displayed order. Never put answer choices into text or passage. Preserve Korean text and the original printed question number when visible; use null when no number is visible. For a full page, return all questions in reading order. If section cannot be determined, use ${dto.defaultSection ?? 'reading'}. ${dto.strictSection ? `Every question MUST use section "${dto.defaultSection}".` : ''} For writing questions, include writingType 51, 52, 53, or 54 and writingInfo when visible. Passage/category/script/writingInfo must be strings or null. Options must contain four strings when present.` },
      { inlineData: { mimeType: dto.mimeType, data: dto.imageBase64 } },
    ]);
    try {
      if (!Array.isArray(generated.questions)) throw new Error();
      const questions = generated.questions.map((question: any) => {
        if (!question || typeof question !== 'object') throw new Error();
        const options = Array.isArray(question.options) ? question.options : [];
        const normalized = options.slice(0, 4).map((option) => typeof option === 'string' ? option.trim() : '');
        while (normalized.length < 4) normalized.push('');
        const text = typeof question.text === 'string' ? question.text.trim() : '';
        const passage = this.nullableString(question.passage);
        const writingInfo = this.nullableString(question.writingInfo);
        if (!text && !passage && normalized.every((option) => !option)) throw new Error();
        const section = dto.strictSection && dto.defaultSection
          ? dto.defaultSection
          : ['reading', 'listening', 'writing'].includes(question.section)
            ? question.section
            : dto.defaultSection ?? 'reading';
        return {
          questionNumber: this.toPositiveInteger(question.questionNumber),
          section,
          writingType: section === 'writing' && [51, 52, 53, 54].includes(Number(question.writingType)) ? Number(question.writingType) : null,
          writingInfo,
          text,
          passage,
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

  async explainTopikQuestion(dto: ExplainTopikQuestionDto) {
    const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [{
      text: this.buildTopikExplanationPrompt(dto),
    }];
    if (dto.imageUrl) {
      const image = await this.loadQuestionImage(dto.imageUrl);
      if (image) parts.push({ inlineData: image });
    }
    const generated = await this.geminiService.generateJsonWithParts(parts);
    if (typeof generated.explanationVi !== 'string' || !generated.explanationVi.trim()) {
      throw new BadGatewayException('AI_SERVICE_FAILED');
    }
    return { explanationVi: generated.explanationVi.trim() };
  }

  private buildTopikExplanationPrompt(dto: ExplainTopikQuestionDto): string {
    const options = dto.options?.map((option, index) => `${String.fromCharCode(65 + index)}. ${option}`).join('\n') ?? '';
    const correctAnswer = dto.correctAnswerIndex === undefined
      ? ''
      : `Đáp án đúng: ${String.fromCharCode(65 + dto.correctAnswerIndex)}${dto.options?.[dto.correctAnswerIndex] ? `. ${dto.options[dto.correctAnswerIndex]}` : ''}`;
    const selectedAnswer = dto.selectedAnswerIndex === undefined
      ? ''
      : `Đáp án người học chọn: ${String.fromCharCode(65 + dto.selectedAnswerIndex)}${dto.options?.[dto.selectedAnswerIndex] ? `. ${dto.options[dto.selectedAnswerIndex]}` : ''}`;
    const writingInstruction = dto.section === 'writing'
      ? dto.referenceAnswer?.trim()
        ? 'Đây là câu viết. Hãy so sánh bài làm của học viên với đáp án tham khảo về nội dung và cách diễn đạt; nêu điểm tốt, lỗi ngữ pháp/từ vựng và gợi ý sửa ngắn gọn bằng tiếng Việt. Không yêu cầu trùng khớp nguyên văn.'
        : 'Đây là câu viết. Đánh giá bài làm theo tiêu chí TOPIK II phù hợp với yêu cầu đề; nêu điểm tốt, lỗi ngữ pháp/từ vựng và gợi ý sửa ngắn gọn bằng tiếng Việt.'
      : 'Giải thích ngắn gọn bằng tiếng Việt vì sao đáp án đúng phù hợp. Nếu đáp án người học chọn khác đáp án đúng, giải thích ngắn gọn vì sao lựa chọn đó chưa đúng.';
    const studentAnswer = dto.section === 'writing' ? `\nBài làm của học viên: ${dto.studentAnswer?.trim() || 'Chưa làm'}` : '';
    const referenceAnswer = dto.section === 'writing' && dto.referenceAnswer?.trim()
      ? `\nĐáp án tham khảo của quản trị viên: ${dto.referenceAnswer}`
      : '';
    return `Bạn là gia sư TOPIK. ${writingInstruction} Chỉ trả về JSON với trường explanationVi là một lời giải thích tiếng Việt ngắn gọn.\nPhần thi: ${dto.section}\nĐề bài: ${dto.text ?? ''}\nNội dung câu hỏi / đoạn văn: ${dto.passage ?? ''}\nLời thoại: ${dto.script ?? ''}${studentAnswer}${referenceAnswer}\nCác lựa chọn:\n${options}\n${correctAnswer}\n${selectedAnswer}`;
  }

  private async loadQuestionImage(imageUrl: string): Promise<{ mimeType: string; data: string } | undefined> {
    try {
      const parsedUrl = new URL(imageUrl);
      const uploadMarker = '/uploads/';
      const uploadIndex = parsedUrl.pathname.indexOf(uploadMarker);
      let imageBuffer: Buffer;
      let mimeType: string;

      if (uploadIndex >= 0) {
        const relativePath = decodeURIComponent(parsedUrl.pathname.slice(uploadIndex + uploadMarker.length));
        const segments = relativePath.split('/').filter(Boolean);
        if (segments.some((segment) => segment === '.' || segment === '..')) return undefined;
        const uploadsRoot = resolve(__dirname, '..', '..', '..', 'uploads');
        const imagePath = resolve(uploadsRoot, ...segments);
        if (!imagePath.startsWith(`${uploadsRoot}${sep}`)) return undefined;
        mimeType = this.imageMimeType(imagePath);
        if (!mimeType) return undefined;
        imageBuffer = await readFile(imagePath);
      } else if (parsedUrl.protocol === 'https:' && parsedUrl.hostname === 'res.cloudinary.com') {
        const response = await fetch(parsedUrl, { signal: AbortSignal.timeout(10000) });
        if (!response.ok) return undefined;
        mimeType = response.headers.get('content-type')?.split(';')[0]?.trim() ?? '';
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) return undefined;
        const contentLength = Number(response.headers.get('content-length'));
        if (Number.isFinite(contentLength) && contentLength > 10_000_000) return undefined;
        imageBuffer = Buffer.from(await response.arrayBuffer());
        if (imageBuffer.byteLength > 10_000_000) return undefined;
      } else {
        return undefined;
      }

      if (imageBuffer.byteLength > 10_000_000) return undefined;
      return { mimeType, data: imageBuffer.toString('base64') };
    } catch {
      return undefined;
    }
  }

  private imageMimeType(imagePath: string): string | undefined {
    const extension = extname(imagePath).toLowerCase();
    if (extension === '.jpg' || extension === '.jpeg') return 'image/jpeg';
    if (extension === '.png') return 'image/png';
    if (extension === '.webp') return 'image/webp';
    return undefined;
  }

  async parseTopikAnswers(dto: { text?: string; pages?: Array<{ imageBase64: string; mimeType: string }> }) {
    const basePrompt = 'Extract numbered multiple-choice answer keys from this TOPIK answer key. Return JSON {"answers":[{"questionNumber":1,"answerIndex":0,"section":"listening"}]}. questionNumber is 1-based, answerIndex maps A/①/1 to 0, B/②/2 to 1, C/③/3 to 2, D/④/4 to 3, and section is "listening" (듣기) or "reading" (읽기) if indicated, otherwise null. Ignore writing/open-ended answers (51-54) and unreadable entries.';
    const parts = dto.pages?.length
      ? [
          ...dto.pages.map((page) => ({ inlineData: { mimeType: page.mimeType, data: page.imageBase64 } })),
          { text: basePrompt },
        ]
      : [{ text: `${basePrompt} Text: ${JSON.stringify(dto.text ?? '')}` }];
    const generated = await this.geminiService.generateJsonWithParts(parts);
    if (!Array.isArray(generated.answers)) throw new BadGatewayException('AI_SERVICE_FAILED');
    return {
      answers: generated.answers
        .map((item: any) => ({
          questionNumber: this.toFiniteNumber(item?.questionNumber),
          answerIndex: this.toFiniteNumber(item?.answerIndex),
          section: item?.section === 'listening' || item?.section === 'reading' ? item.section : undefined,
        }))
        .filter((item) => Number.isInteger(item.questionNumber) && item.questionNumber >= 1 && Number.isInteger(item.answerIndex) && item.answerIndex >= 0 && item.answerIndex <= 3),
    };
  }

  async parseTopikScripts(dto: { text?: string; pages?: Array<{ imageBase64: string; mimeType: string }> }) {
    const basePrompt = 'Extract listening transcripts by question number from the provided TOPIK transcript text or image. The image may be a full transcript page or a cropped single-question region. Return JSON {"scripts":[{"questionNumber":1,"script":"..."}]}. questionNumber is 1-based; preserve Korean wording. For cropped regions, infer the printed question number when visible and return its complete spoken script.';
    const parts = dto.pages?.length
      ? [
          ...dto.pages.map((page) => ({ inlineData: { mimeType: page.mimeType, data: page.imageBase64 } })),
          { text: basePrompt },
        ]
      : [{ text: `${basePrompt} Text: ${JSON.stringify(dto.text ?? '')}` }];
    const generated = await this.geminiService.generateJsonWithParts(parts);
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

  async gradeWriting(dto: GradeWritingDto, image?: { mimeType: string; data: string }) {
    const question53 = dto.questionNumber === 53;
    const shortAnswer = dto.questionNumber === 51 || dto.questionNumber === 52;
    const maxScore = shortAnswer ? 20 : question53 ? 30 : 50;
    const rubric = shortAnswer ? `Question ${dto.questionNumber} contains two fill-in blanks (ㄱ) and (ㄴ), worth 10 points each (20 total). Candidate answer has one response per line. Evaluate fit and grammatical naturalness separately.` : question53 ? 'Question 53 (30 points): content 7, task fulfillment 7, language use 16.' : 'Question 54 (50 points): content 12, task fulfillment 12, language use 26.';
    const prompt = `Grade this TOPIK II Writing question ${dto.questionNumber}. Prompt: ${dto.promptText}\nCandidate answer: ${dto.answerText}\n${dto.gradingCriteria ? `Admin grading criteria: ${dto.gradingCriteria}\n` : ''}${dto.modelEssay ? `Admin reference essay (use as content/style reference, do not require exact wording): ${dto.modelEssay}\n` : ''}Use the official style rubric. ${rubric} Return JSON only: {"score":number,"criteria":[{"name":string,"score":number,"maxScore":number,"commentVi":string}],"corrections":[{"original":string,"corrected":string,"explanationVi":string}],"modelEssay":string,"overallFeedbackVi":string}. Vietnamese comments, Korean correction and essay. Keep total score between 0 and ${maxScore}.`;
    const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [{ text: prompt }];
    if (image) parts.push({ inlineData: image });
    const generated = await this.geminiService.generateJsonWithParts(parts);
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
    const serviceUrl = process.env.AI_SERVICE_URL || 'http://localhost:8001';
    const form = new FormData();
    form.append('image', new Blob([new Uint8Array(file.buffer)], { type: file.mimetype }), file.originalname);
    form.append('corners', JSON.stringify(dto.corners));
    form.append('rows', String(dto.rows));
    form.append('cols', String(dto.cols ?? 25));
    form.append('rotationDeg', String(dto.rotationDeg));
    form.append('tiltDeg', String(dto.tiltDeg));
    try {
      const response = await fetch(`${serviceUrl}/ocr/wongoji`, { method: 'POST', body: form, signal: AbortSignal.timeout(120000) });
      if (!response.ok) throw new Error('OCR request failed');
      const result = await response.json();
      return { rows: result.rows, confidences: result.confidences, flags: result.flags, alignWarning: result.alignWarning, elapsedMs: result.elapsedMs };
    } catch {
      throw new ServiceUnavailableException('AI_OCR_UNAVAILABLE');
    }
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
