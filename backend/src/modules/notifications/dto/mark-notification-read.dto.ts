import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export const NOTIFICATION_REACTIONS = ['❤️', '🔥', '👍'] as const;

export class MarkNotificationReadDto {
  @IsOptional()
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @MaxLength(20)
  @IsIn(NOTIFICATION_REACTIONS)
  reaction?: string;
}
