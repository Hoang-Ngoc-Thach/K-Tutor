import { BadGatewayException, BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { readFile } from 'fs/promises';
import { extname, resolve, sep } from 'path';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TranslationCache } from './entities/translation-cache.entity';
import { GeminiService } from './gemini.service';
import { OcrTopikQuestionDto } from './dto/ocr-topik-question.dto';
import { GradeWritingDto, OcrWritingDto } from './dto/writing-ai.dto';
import { ExplainTopikQuestionDto } from './dto/explain-topik-question.dto';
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
      `Translate only this selected Korean word into concise Vietnamese. Do not translate or explain a surrounding sentence. Return only a JSON object with string fields: meaningVi, partOfSpeech (one of Danh từ, Động từ, Tính từ, Cụm từ, or an appropriate label), and pronunciation (Hangul or romanized pronunciation hint when helpful, otherwise empty string). Selected Korean word: ${JSON.stringify(text)}`,
    );
    let record: Partial<TranslationCache>;
    try {
      record = {
        sourceText: text,
        meaningVi: this.stringField(generated.meaningVi, true),
        partOfSpeech: this.stringField(generated.partOfSpeech),
        pronunciation: this.stringField(generated.pronunciation),
        exampleKo: null,
        exampleVi: null,
      };
    } catch {
      throw new BadGatewayException('AI_SERVICE_FAILED');
    }

    if (
      record.meaningVi.length > 500 ||
      (record.partOfSpeech && record.partOfSpeech.length > 80) ||
      (record.pronunciation && record.pronunciation.length > 150)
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
  // BƯỚC 1: Gửi ảnh và yêu cầu cho Gemini nhận diện nội dung
  const generated = await this.geminiService.generateJsonWithParts([
    {
      text: `
        Read the TOPIK ${dto.mode === 'page' ? 'exam page' : 'question'} in the attached image.

        Return JSON:
        {
          "questions": [
            {
              "questionNumber": 1,
              "section": "reading|listening|writing",
              "writingType": 51,
              "writingInfo": null,
              "text": "instruction or shared header",
              "passage": "specific question sentence or reading passage",
              "options": ["A", "B", "C", "D"],
              "category": null,
              "script": null
            }
          ]
        }.

        Map text ONLY to a shared instruction/header line applying to one or more questions
        (for example "※ [49~50] 다음을 듣고 물음에 답하십시오. (각 2점)" or "※ [1~2] ...").

        Map passage to the specific question sentence or reading passage.
        Map options to the four answer choices in displayed order.
        Never put answer choices into text or passage.

        Preserve Korean text and the original printed question number when visible;
        use null when no number is visible.

        For a full page, return all questions in reading order.

        If section cannot be determined, use ${dto.defaultSection ?? 'reading'}.

        ${dto.strictSection
          ? `Every question MUST use section "${dto.defaultSection}".`
          : ''
        }

        For writing questions, include writingType 51, 52, 53, or 54
        and writingInfo when visible.

        Passage/category/script/writingInfo must be strings or null.
        Options must contain four strings when present.
      `
    },
    {
      inlineData: {
        mimeType: dto.mimeType,
        data: dto.imageBase64
      }
    }
  ]);

  // BƯỚC 2: Kiểm tra và chuẩn hóa dữ liệu Gemini trả về
  try {
    if (!Array.isArray(generated.questions)) {
      throw new Error();
    }

    const questions = generated.questions.map((question: any) => {
      // Kiểm tra từng câu hỏi
      if (!question || typeof question !== 'object') {
        throw new Error();
      }

      // Chuẩn hóa 4 đáp án
      const options = Array.isArray(question.options)
        ? question.options
        : [];

      const normalized = options
        .slice(0, 4)
        .map((option) =>
          typeof option === 'string' ? option.trim() : ''
        );

      while (normalized.length < 4) {
        normalized.push('');
      }

      // Chuẩn hóa nội dung câu hỏi
      const text = typeof question.text === 'string'
        ? question.text.trim()
        : '';

      const passage = this.nullableString(question.passage);
      const writingInfo = this.nullableString(question.writingInfo);

      // Kiểm tra câu hỏi có nội dung hay không
      if (
        !text &&
        !passage &&
        normalized.every((option) => !option)
      ) {
        throw new Error();
      }

      // Xác định phần thi
      const section = dto.strictSection && dto.defaultSection
        ? dto.defaultSection
        : ['reading', 'listening', 'writing'].includes(question.section)
          ? question.section
          : dto.defaultSection ?? 'reading';

      // Trả về câu hỏi sau khi chuẩn hóa
      return {
        questionNumber: this.toPositiveInteger(question.questionNumber),

        section,

        writingType:
          section === 'writing' &&
          [51, 52, 53, 54].includes(Number(question.writingType))
            ? Number(question.writingType)
            : null,

        writingInfo,
        text,
        passage,
        options: normalized,

        category: this.nullableString(question.category),
        script: this.nullableString(question.script)
      };
    });

    // Kiểm tra danh sách câu hỏi
    if (questions.length === 0) {
      throw new Error();
    }

    // Trả dữ liệu về Controller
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
    const rubric = shortAnswer
      ? `Question ${dto.questionNumber} contains two fill-in blanks (ㄱ) and (ㄴ), worth 10 points each (20 total). Candidate answer has one response per line. Evaluate fit and grammatical naturalness separately.`
      : question53
        ? 'Question 53 (30 points): content 15, task fulfillment 15 (or distribute generously across criteria totaling 30). Be lenient, encouraging, and focus ONLY on the overall content, main ideas, and logical flow of the essay. IGNORE spelling mistakes, typos, word/vocabulary choice errors, spacing issues, and exact statistical figures/numbers. Do NOT deduct points for wrong/inaccurate numbers or vocabulary/spelling errors. Give generous credit whenever the candidate conveys the general topic, structure, or main direction. In overallFeedbackVi and every commentVi, NEVER mention OCR, recognition errors, ignoring spelling/vocabulary/statistics errors, or lenient grading instructions. Write natural, professional feedback as a normal TOPIK examiner, addressing the essay content only.'
        : 'Question 54 (50 points): content 12, task fulfillment 12, language use 26.';
    const gradingStyle = question53
      ? 'Grade leniently and generously, focusing on overall content and ideas rather than strict accuracy.'
      : 'Use the official style rubric faithfully and proportionately. Give partial credit for relevant, understandable work; do not demand wording identical to a model answer or deduct disproportionately for one minor error.';
    const prompt = `Grade this TOPIK II Writing question ${dto.questionNumber}. Prompt: ${dto.promptText}\nCandidate answer: ${dto.answerText}\n${dto.gradingCriteria ? `Admin grading criteria: ${dto.gradingCriteria}\n` : ''}${dto.modelEssay ? `Admin reference essay (use as content/style reference, do not require exact wording): ${dto.modelEssay}\n` : ''}${gradingStyle} ${rubric} Keep commentVi and overallFeedbackVi concise (1–2 sentences each). Provide at most 1–2 concise corrections, or an empty array. Keep modelEssay short and focused. Return JSON only: {"score":number,"criteria":[{"name":string,"score":number,"maxScore":number,"commentVi":string}],"corrections":[{"original":string,"corrected":string,"explanationVi":string}],"modelEssay":string,"overallFeedbackVi":string}. Vietnamese comments, Korean correction and essay. Keep total score between 0 and ${maxScore}.`;
    const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [{ text: prompt }];
    if (image) parts.push({ inlineData: image });
    const generated = await this.geminiService.generateJsonWithParts(parts);
    const criteria = Array.isArray(generated.criteria) ? generated.criteria.filter((item: any) => item && typeof item === 'object').map((item: any) => ({ name: String(item.name ?? ''), score: Number(item.score) || 0, maxScore: Number(item.maxScore) || 0, commentVi: String(item.commentVi ?? '') })) : [];
    const corrections = Array.isArray(generated.corrections) ? generated.corrections.filter((item: any) => item && typeof item === 'object' && typeof item.original === 'string' && typeof item.corrected === 'string').slice(0, 2).map((item: any) => ({ original: item.original, corrected: item.corrected, explanationVi: String(item.explanationVi ?? '') })) : [];
    return { score: Math.max(0, Math.min(maxScore, Number(generated.score) || 0)), maxScore: Number(generated.maxScore) || maxScore, criteria, corrections, modelEssay: typeof generated.modelEssay === 'string' ? generated.modelEssay : '', overallFeedbackVi: typeof generated.overallFeedbackVi === 'string' ? generated.overallFeedbackVi : '' };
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
      cached,
    };
  }
}
