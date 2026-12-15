import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsNotEmpty, IsString, MaxLength, ValidateNested } from 'class-validator';

export class VisionChatTurnDto {
  @IsIn(['user', 'model'])
  role: 'user' | 'model';

  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  text: string;
}

export class VisionChatDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(7_500_000)
  imageBase64: string;

  @IsIn(['image/png', 'image/jpeg', 'image/jpg', 'image/webp'])
  mimeType: string;

  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  message: string;

  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => VisionChatTurnDto)
  history: VisionChatTurnDto[];
}
