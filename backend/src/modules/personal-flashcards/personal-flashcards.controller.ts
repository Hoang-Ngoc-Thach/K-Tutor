import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ResponseMessage } from '../../decorator/customize';
import { JwtAuthGuard } from '../auth/guard/jwt-auth.guard';
import { AuthUser } from '../auth/strategy/jwt.strategy';
import { CreatePersonalCardDto } from './dto/create-personal-card.dto';
import { CreatePersonalDeckDto } from './dto/create-personal-deck.dto';
import { UpdatePersonalCardDto } from './dto/update-personal-card.dto';
import { UpdatePersonalDeckDto } from './dto/update-personal-deck.dto';
import { PersonalFlashcardsService } from './personal-flashcards.service';

@Controller('personal-flashcards')
@UseGuards(JwtAuthGuard)
export class PersonalFlashcardsController {
  constructor(private readonly service: PersonalFlashcardsService) {}

  @Get('decks')
  @ResponseMessage('Get personal decks successfully')
  findDecks(@Req() req: { user: AuthUser }) {
    return this.service.findDecks(req.user.id);
  }

  @Post('decks')
  @ResponseMessage('Create personal deck successfully')
  createDeck(
    @Req() req: { user: AuthUser },
    @Body() dto: CreatePersonalDeckDto,
  ) {
    return this.service.createDeck(req.user.id, dto);
  }

  @Get('decks/:id')
  @ResponseMessage('Get personal deck successfully')
  findDeck(
    @Req() req: { user: AuthUser },
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findDeck(req.user.id, id);
  }

  @Patch('decks/:id')
  @ResponseMessage('Update personal deck successfully')
  updateDeck(
    @Req() req: { user: AuthUser },
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePersonalDeckDto,
  ) {
    return this.service.updateDeck(req.user.id, id, dto);
  }

  @Delete('decks/:id')
  @ResponseMessage('Delete personal deck successfully')
  removeDeck(
    @Req() req: { user: AuthUser },
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.removeDeck(req.user.id, id);
  }

  @Post('decks/:id/cards')
  @ResponseMessage('Create personal card successfully')
  createCard(
    @Req() req: { user: AuthUser },
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreatePersonalCardDto,
  ) {
    return this.service.createCard(req.user.id, id, dto);
  }

  @Patch('cards/:cardId')
  @ResponseMessage('Update personal card successfully')
  updateCard(
    @Req() req: { user: AuthUser },
    @Param('cardId', ParseUUIDPipe) cardId: string,
    @Body() dto: UpdatePersonalCardDto,
  ) {
    return this.service.updateCard(req.user.id, cardId, dto);
  }

  @Delete('cards/:cardId')
  @ResponseMessage('Delete personal card successfully')
  removeCard(
    @Req() req: { user: AuthUser },
    @Param('cardId', ParseUUIDPipe) cardId: string,
  ) {
    return this.service.removeCard(req.user.id, cardId);
  }
}
