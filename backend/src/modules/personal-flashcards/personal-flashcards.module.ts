import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PersonalCard } from './entities/personal-card.entity';
import { PersonalDeck } from './entities/personal-deck.entity';
import { PersonalFlashcardsController } from './personal-flashcards.controller';
import { PersonalFlashcardsService } from './personal-flashcards.service';

@Module({
  imports: [TypeOrmModule.forFeature([PersonalDeck, PersonalCard])],
  controllers: [PersonalFlashcardsController],
  providers: [PersonalFlashcardsService],
})
export class PersonalFlashcardsModule {}
