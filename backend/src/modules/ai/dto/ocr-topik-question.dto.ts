import { IsBoolean, IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class OcrTopikQuestionDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(7_500_000)
  imageBase64: string;

  @IsIn(['image/png', 'image/jpeg', 'image/webp'])
  mimeType: string;

  @IsIn(['single', 'page'])
  mode: string;

  @IsOptional()
  @IsIn(['reading', 'listening', 'writing'])
  defaultSection?: string;

  @IsOptional()
  @IsBoolean()
  strictSection?: boolean;
}
