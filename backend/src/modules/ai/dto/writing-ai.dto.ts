import { BadRequestException } from '@nestjs/common';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class GradeWritingDto {
  @Transform(({ value }) => Number(value))
  @IsIn([51, 52, 53, 54])
  questionNumber: 51 | 52 | 53 | 54;

  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsNotEmpty()
  @MaxLength(3000)
  promptText: string;

  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsNotEmpty()
  @MaxLength(3000)
  answerText: string;

  @IsOptional()
  @IsString()
  @MaxLength(10000)
  modelEssay?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  gradingCriteria?: string;
}

export class OcrWritingDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(40)
  rows: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(10)
  @Max(30)
  cols?: number;

  @Transform(({ value }) => {
    try {
      const points = typeof value === 'string' ? JSON.parse(value) : value;
      if (!Array.isArray(points) || points.length !== 4 || points.some((point) => !Array.isArray(point) || point.length !== 2 || point.some((coordinate) => typeof coordinate !== 'number' || !Number.isFinite(coordinate)))) {
        throw new Error('INVALID_CORNERS');
      }
      return points;
    } catch {
      throw new BadRequestException('INVALID_CORNERS');
    }
  })
  @IsArray()
  @ArrayMinSize(4)
  @ArrayMaxSize(4)
  corners: number[][];

  @Type(() => Number)
  @IsInt()
  @IsIn([0, 90, 180, 270])
  rotationDeg: number;

  @Type(() => Number)
  @IsNumber()
  @Min(-15)
  @Max(15)
  tiltDeg: number;
}
