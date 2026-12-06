import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsNotEmpty, IsNumber, IsString, Max, MaxLength, Min } from 'class-validator';

export class GradeWritingDto {
  @Transform(({ value }) => Number(value))
  @IsIn([53, 54])
  questionNumber: 53 | 54;

  @IsString()
  @IsNotEmpty()
  @MaxLength(3000)
  promptText: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(3000)
  answerText: string;
}

export class OcrWritingDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(40)
  rows: number;

  @Transform(({ value }) => {
    const points = typeof value === 'string' ? JSON.parse(value) : value;
    if (!Array.isArray(points) || points.length !== 4 || points.some((point) => !Array.isArray(point) || point.length !== 2 || point.some((coordinate) => typeof coordinate !== 'number' || !Number.isFinite(coordinate)))) {
      throw new Error('INVALID_CORNERS');
    }
    return points;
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
