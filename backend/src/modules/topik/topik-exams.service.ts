import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { readFile } from 'fs/promises';
import { extname, resolve, sep } from 'path';
import { CreateTopikExamDto } from './dto/create-topik-exam.dto';
import { TopikQuestionDto } from './dto/topik-question.dto';
import { UpdateTopikExamDto } from './dto/update-topik-exam.dto';
import { TopikExam, TopikExamStatus } from './entities/topik-exam.entity';
import { TopikQuestion, TopikSection } from './entities/topik-question.entity';
import { AiService } from '../ai/ai.service';

export type TopikExamSummary = TopikExam & { questionCount: number };
export type TopikExamSummaryForLearner = Pick<
  TopikExamSummary,
  | 'id'
  | 'title'
  | 'level'
  | 'year'
  | 'round'
  | 'durationMinutes'
  | 'status'
  | 'description'
  | 'audioUrl'
  | 'questionCount'
  | 'createdAt'
  | 'updatedAt'
>;

// What a learner receives before submitting: no answers, no explanations.
export interface TopikQuestionForLearner {
  id: string;
  section: TopikSection;
  text: string;
  passage: string | null;
  script: string | null;
  options: string[];
  imageUrl: string | null;
  audioStartSec: number | null;
  audioEndSec: number | null;
  category: string | null;
  sortOrder: number;
  writingType: number | null;
  writingInfo: string | null;
  minCharacters: number | null;
  maxCharacters: number | null;
}

@Injectable()
export class TopikExamsService {
  constructor(
    @InjectRepository(TopikExam)
    private readonly examsRepo: Repository<TopikExam>,
    @InjectRepository(TopikQuestion)
    private readonly questionsRepo: Repository<TopikQuestion>,
    private readonly aiService: AiService,
  ) {}

  // ---- Admin ----

  findAllForAdmin(): Promise<TopikExamSummary[]> {
    return this.findSummaries();
  }

  async findOneForAdmin(id: string): Promise<TopikExam> {
    const exam = await this.examsRepo.findOne({
      where: { id },
      relations: { questions: true },
      order: { questions: { sortOrder: 'ASC' } },
    });
    if (!exam) {
      throw new NotFoundException('TOPIK_EXAM_NOT_FOUND');
    }
    return exam;
  }

  async create(dto: CreateTopikExamDto): Promise<TopikExam> {
    await this.assertTitleAvailable(dto.title);
    const status = dto.status ?? TopikExamStatus.DRAFT;
    this.assertQuestionsValid(dto.questions, dto.level, status);

    const exam = this.examsRepo.create({
      title: dto.title,
      level: dto.level,
      year: dto.year,
      round: dto.round || null,
      durationMinutes: dto.durationMinutes,
      status: dto.status ?? TopikExamStatus.DRAFT,
      description: dto.description || null,
      audioUrl: dto.audioUrl || null,
      audioPublicId: dto.audioPublicId || null,
      questions: dto.questions.map((question, index) =>
        this.questionsRepo.create(this.toQuestionFields(question, index)),
      ),
    });
    const saved = await this.examsRepo.save(exam);
    return this.findOneForAdmin(saved.id);
  }

  async update(id: string, dto: UpdateTopikExamDto): Promise<TopikExam> {
    const exam = await this.examsRepo.findOne({ where: { id } });
    if (!exam) {
      throw new NotFoundException('TOPIK_EXAM_NOT_FOUND');
    }

    if (dto.title !== undefined) {
      await this.assertTitleAvailable(dto.title, id);
      exam.title = dto.title;
    }
    if (dto.level !== undefined) exam.level = dto.level;
    if (dto.year !== undefined) exam.year = dto.year;
    if (dto.round !== undefined) exam.round = dto.round || null;
    if (dto.durationMinutes !== undefined) {
      exam.durationMinutes = dto.durationMinutes;
    }
    if (dto.status !== undefined) exam.status = dto.status;
    if (dto.description !== undefined) {
      exam.description = dto.description || null;
    }
    if (dto.audioUrl !== undefined) exam.audioUrl = dto.audioUrl || null;
    if (dto.audioPublicId !== undefined) {
      exam.audioPublicId = dto.audioPublicId || null;
    }
    const nextLevel = dto.level ?? exam.level;
    const nextStatus = dto.status ?? exam.status;
    if (dto.questions !== undefined) {
      this.assertQuestionsValid(dto.questions, nextLevel, nextStatus);
    } else if (nextStatus === TopikExamStatus.PUBLISHED) {
      const existing = await this.findOneForAdmin(id);
      this.assertQuestionsValid(
        existing.questions as unknown as TopikQuestionDto[],
        nextLevel,
        nextStatus,
      );
    }

    // Exam fields and the replaced questions are saved together or not at all.
    await this.examsRepo.manager.transaction(async (manager) => {
      await manager.save(TopikExam, exam);

      if (dto.questions !== undefined) {
        await manager.delete(TopikQuestion, { examId: id });
        await manager.save(
          TopikQuestion,
          dto.questions.map((question, index) =>
            manager.create(TopikQuestion, {
              ...this.toQuestionFields(question, index),
              examId: id,
            }),
          ),
        );
      }
    });

    return this.findOneForAdmin(id);
  }

  // Deleting an exam also deletes its questions and attempts (CASCADE).
  async remove(id: string): Promise<{ id: string }> {
    const exam = await this.examsRepo.findOne({ where: { id } });
    if (!exam) {
      throw new NotFoundException('TOPIK_EXAM_NOT_FOUND');
    }
    await this.examsRepo.remove(exam);
    return { id };
  }

  // ---- Learner ----

  async findPublished(): Promise<TopikExamSummaryForLearner[]> {
    const exams = await this.findSummaries(TopikExamStatus.PUBLISHED);
    return exams.map((exam) => ({
      id: exam.id,
      title: exam.title,
      level: exam.level,
      year: exam.year,
      round: exam.round,
      durationMinutes: exam.durationMinutes,
      status: exam.status,
      description: exam.description,
      audioUrl: exam.audioUrl,
      questionCount: exam.questionCount,
      createdAt: exam.createdAt,
      updatedAt: exam.updatedAt,
    }));
  }

  async findPublishedForLearner(id: string) {
    const exam = await this.findPublishedWithQuestions(id);

    return {
      id: exam.id,
      title: exam.title,
      level: exam.level,
      year: exam.year,
      round: exam.round,
      durationMinutes: exam.durationMinutes,
      status: exam.status,
      description: exam.description,
      audioUrl: exam.audioUrl,
      // List only the fields that are safe to show before submitting:
      // no correct answer and no explanation.
      questions: exam.questions.map((question): TopikQuestionForLearner => ({
        id: question.id,
        section: question.section,
        text: question.text,
        passage: question.passage,
        script: question.script,
        options: question.options,
        imageUrl: question.imageUrl,
        audioStartSec: question.audioStartSec,
        audioEndSec: question.audioEndSec,
        category: question.category,
        sortOrder: question.sortOrder,
        writingType: question.writingType,
        writingInfo: question.writingInfo,
        minCharacters: question.minCharacters,
        maxCharacters: question.maxCharacters,
      })),
    };
  }

  async gradePublishedWritingAnswer(examId: string, questionId: string, answerText: string) {
    const exam = await this.findPublishedWithQuestions(examId);
    const question = exam.questions.find(
      (item) => item.id === questionId && item.section === TopikSection.WRITING,
    );
    if (!question) throw new NotFoundException('TOPIK_WRITING_QUESTION_NOT_FOUND');
    if (![51, 52, 53, 54].includes(question.writingType)) {
      throw new BadRequestException('TOPIK_WRITING_FIELDS_REQUIRED');
    }

    const answer = answerText.trim();
    if (!answer || answer.length > 5000) {
      throw new BadRequestException('TOPIK_WRITING_ANSWER_INVALID');
    }

    const image = question.imageUrl
      ? await this.loadWritingImage(question.imageUrl)
      : undefined;
    const result = await this.aiService.gradeWriting({
      questionNumber: question.writingType as 51 | 52 | 53 | 54,
      promptText: [question.text, question.writingInfo].filter((value) => value?.trim()).join('\n\n') || `TOPIK II Writing Question ${question.writingType}`,
      answerText: answer,
      modelEssay: question.modelEssay ?? undefined,
      gradingCriteria: question.gradingCriteria ?? undefined,
    }, image);
    return { ...result, modelEssay: question.modelEssay };
  }

  private async loadWritingImage(imageUrl: string) {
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

  // Used by the attempts service, which needs the correct answers.
  async findPublishedWithQuestions(id: string): Promise<TopikExam> {
    const exam = await this.examsRepo.findOne({
      where: { id, status: TopikExamStatus.PUBLISHED },
      relations: { questions: true },
      order: { questions: { sortOrder: 'ASC' } },
    });
    if (!exam) {
      throw new NotFoundException('TOPIK_EXAM_NOT_FOUND');
    }
    return exam;
  }

  // ---- Helpers ----

  private async findSummaries(
    status?: TopikExamStatus,
  ): Promise<TopikExamSummary[]> {
    const exams = await this.examsRepo.find({
      where: status ? { status } : {},
      order: { year: 'DESC', level: 'ASC', title: 'ASC' },
    });

    if (exams.length === 0) {
      return [];
    }

    const rows = await this.questionsRepo
      .createQueryBuilder('question')
      .select('question.examId', 'examId')
      .addSelect('COUNT(*)', 'count')
      .where('question.examId IN (:...examIds)', {
        examIds: exams.map((exam) => exam.id),
      })
      .groupBy('question.examId')
      .getRawMany<{ examId: string; count: string | number }>();
    const counts = new Map(rows.map((row) => [row.examId, Number(row.count)]));

    return exams.map((exam) => ({
      ...exam,
      questionCount: counts.get(exam.id) ?? 0,
    }));
  }

  private toQuestionFields(question: TopikQuestionDto, sortOrder: number) {
    const isListening = question.section === TopikSection.LISTENING;
    const isWriting = question.section === TopikSection.WRITING;
    return {
      section: question.section,
      text: question.text ?? '',
      passage: question.passage || null,
      script: isListening ? question.script || null : null,
      options: isWriting ? [] : question.options ?? [],
      answerIndex: isWriting ? null : question.answerIndex ?? null,
      sourceNumber: question.sourceNumber ?? null,
      explanation: question.explanation || null,
      imageUrl: question.imageUrl || null,
      imagePublicId: question.imagePublicId || null,
      audioStartSec: isListening ? (question.audioStartSec ?? null) : null,
      audioEndSec: isListening ? (question.audioEndSec ?? null) : null,
      category: question.category || null,
      writingType: isWriting ? question.writingType ?? null : null,
      writingInfo: isWriting ? question.writingInfo || null : null,
      minCharacters: isWriting ? question.minCharacters ?? null : null,
      maxCharacters: isWriting ? question.maxCharacters ?? null : null,
      modelEssay: isWriting ? question.modelEssay || null : null,
      gradingCriteria: isWriting ? question.gradingCriteria || null : null,
      sortOrder,
    };
  }

  private assertQuestionsValid(
    questions: TopikQuestionDto[],
    level: string,
    _status: TopikExamStatus = TopikExamStatus.DRAFT,
  ): void {
    for (const question of questions) {
      if (question.section === TopikSection.WRITING) {
        if (level !== 'TOPIK II') {
          throw new BadRequestException('TOPIK_WRITING_REQUIRES_TOPIK_II');
        }
        if (
          question.minCharacters != null &&
          question.maxCharacters != null &&
          question.minCharacters > question.maxCharacters
        ) {
          throw new BadRequestException('TOPIK_WRITING_LENGTH_INVALID');
        }
      }
    }
  }

  private async assertTitleAvailable(
    title: string,
    ignoreId?: string,
  ): Promise<void> {
    const existing = await this.examsRepo.findOne({ where: { title } });
    if (existing && existing.id !== ignoreId) {
      throw new ConflictException('TOPIK_EXAM_TITLE_EXISTS');
    }
  }
}
