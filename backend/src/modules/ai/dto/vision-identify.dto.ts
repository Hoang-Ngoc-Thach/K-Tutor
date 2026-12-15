import { IsIn, IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class VisionIdentifyDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(7_500_000)
  imageBase64: string;

  @IsIn(['image/png', 'image/jpeg', 'image/jpg', 'image/webp'])
  mimeType: string;
}
