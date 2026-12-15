import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, QueryFailedError, Repository } from 'typeorm';
import { Vocabulary } from '../learning/entities/vocabulary.entity';
import { SetLearnedDto } from './dto/set-learned.dto';
import { LearnedVocabulary } from './entities/learned-vocabulary.entity';

@Injectable()
export class StudyService {
  constructor(
    @InjectRepository(LearnedVocabulary)
    private readonly learnedRepo: Repository<LearnedVocabulary>,
    @InjectRepository(Vocabulary)
    private readonly vocabRepo: Repository<Vocabulary>,
  ) {}

  // ---- Learned words ----

  async findLearned(userId: string, topicId?: string) {
    const query = this.learnedRepo
      .createQueryBuilder('learned')
      .innerJoin('learned.vocabulary', 'vocabulary')
      .select('learned.vocabularyId', 'vocabularyId')
      .addSelect('vocabulary.topicId', 'topicId')
      .where('learned.userId = :userId', { userId });
    if (topicId) {
      query.andWhere('vocabulary.topicId = :topicId', { topicId });
    }

    const items = await query.getRawMany<{
      vocabularyId: string;
      topicId: string;
    }>();
    return { count: items.length, items };
  }

  // Marks (or un-marks) words as learned. Safe to call repeatedly.
  async setLearned(userId: string, dto: SetLearnedDto) {
    const ids = [...new Set(dto.vocabularyIds)];

    const found = await this.vocabRepo.count({ where: { id: In(ids) } });
    if (found !== ids.length) {
      throw new NotFoundException('VOCABULARY_NOT_FOUND');
    }

    if (dto.learned) {
      const existing = await this.learnedRepo.find({
        where: { userId, vocabularyId: In(ids) },
        select: { vocabularyId: true },
      });
      const have = new Set(existing.map((row) => row.vocabularyId));
      const toAdd = ids.filter((id) => !have.has(id));

      if (toAdd.length > 0) {
        try {
          await this.learnedRepo.save(
            toAdd.map((vocabularyId) =>
              this.learnedRepo.create({ userId, vocabularyId }),
            ),
          );
        } catch (error) {
          // Two quick clicks can race; the word is already saved then.
          const isDuplicate =
            error instanceof QueryFailedError &&
            (error.driverError as { code?: string })?.code === 'ER_DUP_ENTRY';
          if (!isDuplicate) throw error;
        }
      }
    } else {
      await this.learnedRepo.delete({ userId, vocabularyId: In(ids) });
    }

    return {
      learnedCount: await this.learnedRepo.count({ where: { userId } }),
    };
  }

}
