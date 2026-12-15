import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class ExplainTopikQuestionDto {
  @IsIn(['reading', 'listening', 'writing'])
  section: 'reading' | 'listening' | 'writing';

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  text?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  passage?: string;

  @IsOptional()
  @IsString()
  @MaxLength(3000)
  script?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  studentAnswer?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10000)
  referenceAnswer?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(4)
  @IsString({ each: true })
  @MaxLength(1000, { each: true })
  options?: string[];

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(3)
  correctAnswerIndex?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(3)
  selectedAnswerIndex?: number;

  @IsOptional()
  @IsString()
  @MaxLength(2048)
  imageUrl?: string;
}
