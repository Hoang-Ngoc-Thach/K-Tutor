import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { UsersService } from '../users/users.service';
import { AuthService } from './auth.service';
import { FaceImageDto } from './dto/face-auth.dto';
import { AuthUser } from './strategy/jwt.strategy';

const DEFAULT_FACE_SERVICE_URL = 'http://127.0.0.1:8002';
const DEFAULT_MATCH_THRESHOLD = 0.45;
const FACE_TIMEOUT_MS = 15000;

function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return -1;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : -1;
}

@Injectable()
export class FaceAuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly authService: AuthService,
  ) {}

  async getStatus(userId: string) {
    const user = await this.usersService.findById(userId);
    if (!user) throw new NotFoundException('USER_NOT_FOUND');
    return {
      enrolled: Boolean(user.faceEnrolledAt),
      faceEnrolledAt: user.faceEnrolledAt,
    };
  }

  async enroll(userId: string, dto: FaceImageDto) {
    const user = await this.usersService.findById(userId);
    if (!user) throw new NotFoundException('USER_NOT_FOUND');

    const embedding = await this.extractEmbedding(dto.imageBase64, dto.mimeType);
    const faceEnrolledAt = new Date();
    await this.usersService.updateFaceEmbedding(userId, embedding, faceEnrolledAt);
    return { enrolled: true, faceEnrolledAt };
  }

  async remove(userId: string) {
    const user = await this.usersService.findById(userId);
    if (!user) throw new NotFoundException('USER_NOT_FOUND');
    await this.usersService.updateFaceEmbedding(userId, null, null);
    return { enrolled: false, faceEnrolledAt: null };
  }

  async login(
    dto: FaceImageDto,
  ): Promise<{ accessToken: string; user: AuthUser }> {
    const probe = await this.extractEmbedding(dto.imageBase64, dto.mimeType);
    const candidates = await this.usersService.findAllWithFaceEmbedding();
    if (candidates.length === 0) {
      throw new UnauthorizedException('FACE_NOT_RECOGNIZED');
    }

    const thresholdRaw = Number(process.env.FACE_MATCH_THRESHOLD);
    const threshold =
      Number.isFinite(thresholdRaw) && thresholdRaw > 0 && thresholdRaw < 1
        ? thresholdRaw
        : DEFAULT_MATCH_THRESHOLD;

    let bestUser = candidates[0];
    let bestScore = -1;
    for (const candidate of candidates) {
      if (!Array.isArray(candidate.faceEmbedding)) continue;
      const score = cosineSimilarity(probe, candidate.faceEmbedding);
      if (score > bestScore) {
        bestScore = score;
        bestUser = candidate;
      }
    }

    if (bestScore < threshold) {
      throw new UnauthorizedException('FACE_NOT_RECOGNIZED');
    }

    return this.authService.issueSession(bestUser);
  }

  private async extractEmbedding(
    imageBase64: string,
    mimeType?: string,
  ): Promise<number[]> {
    const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/i, '').trim();
    const buffer = Buffer.from(cleanBase64, 'base64');
    if (buffer.length === 0) {
      throw new BadRequestException('INVALID_IMAGE');
    }

    const serviceUrl = (
      process.env.FACE_SERVICE_URL || DEFAULT_FACE_SERVICE_URL
    ).replace(/\/$/, '');

    const form = new FormData();
    const safeMime =
      mimeType && /^image\/(jpeg|jpg|png|webp)$/i.test(mimeType)
        ? mimeType
        : 'image/jpeg';
    form.append('image', new Blob([buffer], { type: safeMime }), 'face.jpg');

    let response: Response;
    try {
      response = await fetch(`${serviceUrl}/face/embedding`, {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(FACE_TIMEOUT_MS),
      });
    } catch {
      throw new ServiceUnavailableException('FACE_SERVICE_UNAVAILABLE');
    }

    const payload = (await response.json().catch(() => ({}))) as {
      detail?: string;
      embedding?: unknown;
    };

    if (!response.ok) {
      const code = payload.detail || 'FACE_EMBEDDING_FAILED';
      if (response.status === 503) {
        throw new ServiceUnavailableException(code);
      }
      throw new BadRequestException(code);
    }

    if (
      !Array.isArray(payload.embedding) ||
      payload.embedding.length === 0 ||
      !payload.embedding.every((v) => typeof v === 'number' && Number.isFinite(v))
    ) {
      throw new ServiceUnavailableException('FACE_SERVICE_UNAVAILABLE');
    }

    return payload.embedding;
  }
}
