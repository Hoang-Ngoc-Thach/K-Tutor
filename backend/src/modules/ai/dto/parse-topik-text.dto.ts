import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

export class PdfPageImageDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(7_500_000)
  imageBase64: string;

  @IsIn(['image/png', 'image/jpeg', 'image/webp'])
  mimeType: string;
}

export class ParseTopikTextDto {
  @ValidateIf((object: ParseTopikTextDto) => !object.pages?.length || object.text !== undefined)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(100_000)
  text?: string;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => PdfPageImageDto)
  pages?: PdfPageImageDto[];
}
