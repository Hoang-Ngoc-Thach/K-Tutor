import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CreatePersonalCardDto } from './dto/create-personal-card.dto';
import { CreatePersonalDeckDto } from './dto/create-personal-deck.dto';
import { UpdatePersonalCardDto } from './dto/update-personal-card.dto';
import { UpdatePersonalDeckDto } from './dto/update-personal-deck.dto';
import { PersonalCard } from './entities/personal-card.entity';
import { PersonalDeck } from './entities/personal-deck.entity';

@Injectable()
export class PersonalFlashcardsService {
  constructor(
    @InjectRepository(PersonalDeck)
    private readonly decksRepo: Repository<PersonalDeck>,
    @InjectRepository(PersonalCard)
    private readonly cardsRepo: Repository<PersonalCard>,
  ) {}

  async findDecks(userId: string) {
    const decks = await this.decksRepo.find({
      where: { userId },
      order: { updatedAt: 'DESC' },
    });
    if (decks.length === 0) return [];

    const counts = await this.cardsRepo
      .createQueryBuilder('card')
      .select('card.deckId', 'deckId')
      .addSelect('COUNT(card.id)', 'cardCount')
      .where('card.userId = :userId', { userId })
      .andWhere('card.deckId IN (:...deckIds)', {
        deckIds: decks.map((deck) => deck.id),
      })
      .groupBy('card.deckId')
      .getRawMany<{ deckId: string; cardCount: string }>();
    const countByDeck = new Map(
      counts.map((row) => [row.deckId, Number(row.cardCount)]),
    );
    return decks.map((deck) => ({
      ...deck,
      cardCount: countByDeck.get(deck.id) ?? 0,
    }));
  }

  async createDeck(userId: string, dto: CreatePersonalDeckDto) {
    await this.assertTitleAvailable(userId, dto.title);
    return this.decksRepo.save(
      this.decksRepo.create({
        userId,
        title: dto.title,
        description: dto.description ?? null,
      }),
    );
  }

  async findDeck(userId: string, id: string) {
    const deck = await this.decksRepo.findOne({
      where: { id, userId },
      relations: { cards: true },
      order: { cards: { createdAt: 'DESC' } },
    });
    if (!deck) throw new NotFoundException('DECK_NOT_FOUND');
    return deck;
  }

  async updateDeck(userId: string, id: string, dto: UpdatePersonalDeckDto) {
    const deck = await this.requireDeck(userId, id);
    if (dto.title !== undefined && dto.title !== deck.title) {
      await this.assertTitleAvailable(userId, dto.title, id);
      deck.title = dto.title;
    }
    if (dto.description !== undefined) deck.description = dto.description;
    return this.decksRepo.save(deck);
  }

  async removeDeck(userId: string, id: string) {
    const deck = await this.requireDeck(userId, id);
    await this.decksRepo.remove(deck);
    return { id };
  }

  async createCard(userId: string, deckId: string, dto: CreatePersonalCardDto) {
    await this.requireDeck(userId, deckId);
    return this.cardsRepo.save(
      this.cardsRepo.create({
        ...dto,
        deckId,
        userId,
        example: dto.example ?? null,
        note: dto.note ?? null,
      }),
    );
  }

  async updateCard(userId: string, cardId: string, dto: UpdatePersonalCardDto) {
    const card = await this.cardsRepo.findOne({
      where: { id: cardId, userId },
    });
    if (!card) throw new NotFoundException('CARD_NOT_FOUND');
    Object.assign(card, dto);
    return this.cardsRepo.save(card);
  }

  async removeCard(userId: string, cardId: string) {
    const card = await this.cardsRepo.findOne({
      where: { id: cardId, userId },
    });
    if (!card) throw new NotFoundException('CARD_NOT_FOUND');
    await this.cardsRepo.remove(card);
    return { id: cardId };
  }

  private async requireDeck(userId: string, id: string): Promise<PersonalDeck> {
    const deck = await this.decksRepo.findOne({ where: { id, userId } });
    if (!deck) throw new NotFoundException('DECK_NOT_FOUND');
    return deck;
  }

  private async assertTitleAvailable(
    userId: string,
    title: string,
    ignoreId?: string,
  ) {
    const existing = await this.decksRepo.findOne({
      where: { userId, title },
      select: { id: true },
    });
    if (existing && existing.id !== ignoreId) {
      throw new ConflictException('DECK_TITLE_EXISTS');
    }
  }
}
