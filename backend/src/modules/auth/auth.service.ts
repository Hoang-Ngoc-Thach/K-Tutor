import {
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { QueryFailedError } from 'typeorm';
import { User, UserRole } from '../users/entities/user.entity';
import { UsersService } from '../users/users.service';
import { EmailVerificationService } from './email-verification.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { AuthUser, JwtPayload } from './strategy/jwt.strategy';

const BCRYPT_SALT_ROUNDS = 10;

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly emailVerification: EmailVerificationService,
  ) {}

  async register(
    dto: RegisterDto,
  ): Promise<{ id: string; email: string; emailSent: boolean }> {
    // Đã bỏ nhánh if kiểm tra findByEmail ở đây

    const password = await bcrypt.hash(dto.password, BCRYPT_SALT_ROUNDS);

    try {
      const user = await this.usersService.create({
        email: dto.email,
        password,
      });
      // The learner cannot log in until the emailed link is confirmed.
      const emailSent = await this.emailVerification.sendFor(user);
      return { id: user.id, email: user.email, emailSent };
    } catch (error) {
      // Dựa hoàn toàn vào database để bắt lỗi trùng email
      if (
        error instanceof QueryFailedError &&
        (error as any).code === 'ER_DUP_ENTRY'
      ) {
        throw new ConflictException('Email already exists');
      }
      throw error;
    }
  }

  async login(dto: LoginDto): Promise<{ accessToken: string; user: AuthUser }> {
    const user = await this.validateUser(dto.email, dto.password);
    return this.issueSession(user);
  }

  async issueSession(
    user: User,
  ): Promise<{ accessToken: string; user: AuthUser }> {
    if (user.locked) {
      throw new ForbiddenException('ACCOUNT_LOCKED');
    }

    // Checked after credential verification, so it does not reveal which emails exist.
    if (user.role === UserRole.LEARNER && !user.emailVerifiedAt) {
      throw new ForbiddenException('EMAIL_NOT_VERIFIED');
    }

    await this.usersService.updateLastLoginAt(user.id, new Date());

    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
    };

    return {
      accessToken: await this.jwtService.signAsync(payload),
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        goal: user.goal,
      },
    };
  }

  async touchLastLoginAt(userId: string) {
    await this.usersService.touchLastLoginAtIfStale(userId);
  }

  async validateUser(email: string, password: string): Promise<User> {
    const user = await this.usersService.findByEmail(email);

    // Trả về lỗi ngay nếu không tìm thấy user
    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // Trả về lỗi ngay nếu sai password
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      throw new UnauthorizedException('Invalid credentials');
    }

    return user;
  }
}
