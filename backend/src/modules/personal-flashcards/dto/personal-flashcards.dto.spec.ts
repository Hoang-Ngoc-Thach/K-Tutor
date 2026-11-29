import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreatePersonalCardDto } from './create-personal-card.dto';
import { CreatePersonalDeckDto } from './create-personal-deck.dto';
import { UpdatePersonalCardDto } from './update-personal-card.dto';
import { UpdatePersonalDeckDto } from './update-personal-deck.dto';

describe('Personal flashcard DTOs', () => {
  it('rejects empty and too-long deck titles', async () => {
    const empty = plainToInstance(CreatePersonalDeckDto, { title: '   ' });
    const tooLong = plainToInstance(CreatePersonalDeckDto, {
      title: 'a'.repeat(101),
    });

    expect(await validate(empty)).not.toHaveLength(0);
    expect(await validate(tooLong)).not.toHaveLength(0);
  });

  it('rejects empty and too-long card words and meanings', async () => {
    const empty = plainToInstance(CreatePersonalCardDto, {
      word: '',
      meaning: '   ',
    });
    const tooLong = plainToInstance(CreatePersonalCardDto, {
      word: '가'.repeat(121),
      meaning: 'a'.repeat(256),
    });

    expect(await validate(empty)).not.toHaveLength(0);
    expect(await validate(tooLong)).not.toHaveLength(0);
  });

  it('accepts valid payloads and optional nullable fields', async () => {
    const deck = plainToInstance(CreatePersonalDeckDto, {
      title: '  Từ vựng  ',
      description: null,
    });
    const card = plainToInstance(CreatePersonalCardDto, {
      word: ' 안녕하세요 ',
      meaning: ' Xin chào ',
      example: null,
      note: null,
    });

    expect(deck.title).toBe('Từ vựng');
    expect(card.word).toBe('안녕하세요');
    expect(card.meaning).toBe('Xin chào');
    expect(await validate(deck)).toHaveLength(0);
    expect(await validate(card)).toHaveLength(0);
  });

  it('rejects null for required fields in partial updates', async () => {
    const deck = plainToInstance(UpdatePersonalDeckDto, { title: null });
    const nullWord = plainToInstance(UpdatePersonalCardDto, { word: null });
    const nullMeaning = plainToInstance(UpdatePersonalCardDto, {
      meaning: null,
    });

    expect(await validate(deck)).not.toHaveLength(0);
    expect(await validate(nullWord)).not.toHaveLength(0);
    expect(await validate(nullMeaning)).not.toHaveLength(0);
  });
});
