import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class FaceImageDto {
  @IsString()
  @IsNotEmpty()
  imageBase64: string;

  @IsOptional()
  @IsString()
  mimeType?: string;
}
