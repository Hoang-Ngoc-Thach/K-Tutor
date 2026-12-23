import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ListUsersQueryDto } from './dto/list-users-query.dto';
import { User, UserRole } from './entities/user.entity';

const VIETNAM_TIME_ZONE = 'Asia/Ho_Chi_Minh';
const DAY_MS = 24 * 60 * 60 * 1000;

function vietnamDateKey(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: VIETNAM_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${value.year}-${value.month}-${value.day}`;
}

function shiftDateKey(dateKey: string, days: number): string {
  return new Date(Date.parse(`${dateKey}T00:00:00.000Z`) + days * DAY_MS)
    .toISOString()
    .slice(0, 10);
}

function daysBetweenDateKeys(from: string, to: string): number {
  return Math.floor((Date.parse(`${to}T00:00:00.000Z`) - Date.parse(`${from}T00:00:00.000Z`)) / DAY_MS);
}

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
  ) {}

  findByEmail(email: string): Promise<User | null> {
    return this.usersRepository.findOne({ where: { email } });
  }

  findById(id: string): Promise<User | null> {
    return this.usersRepository.findOne({ where: { id } });
  }

  create(data: Pick<User, 'email' | 'password'>): Promise<User> {
    const user = this.usersRepository.create(data);
    return this.usersRepository.save(user);
  }

  updateLastLoginAt(id: string, lastLoginAt = new Date()) {
    return this.usersRepository.update(id, { lastLoginAt });
  }

  updateFaceEmbedding(
    id: string,
    faceEmbedding: number[] | null,
    faceEnrolledAt: Date | null,
  ) {
    return this.usersRepository.update(id, { faceEmbedding, faceEnrolledAt });
  }

  findAllWithFaceEmbedding(): Promise<User[]> {
    return this.usersRepository
      .createQueryBuilder('user')
      .addSelect('user.faceEmbedding')
      .where('user.faceEmbedding IS NOT NULL')
      .getMany();
  }

  async touchLastLoginAtIfStale(id: string, now = new Date()) {
    const user = await this.findById(id);
    if (!user) return;
    const stale = !user.lastLoginAt ||
      vietnamDateKey(user.lastLoginAt) !== vietnamDateKey(now) ||
      now.getTime() - user.lastLoginAt.getTime() >= 60 * 60 * 1000; //1h sang milliseconds:
    if (stale) await this.updateLastLoginAt(id, now);
  }

  // Admin list of learners. The password column is never selected.
  // `summary` counts all learners and ignores the filters, for the stat cards.
  async findPage(query: ListUsersQueryDto) {
    const current = query.current ?? 1;
    const pageSize = query.pageSize ?? 10;

    const queryBuilder = this.usersRepository
      .createQueryBuilder('user')
      .where('user.role = :role', { role: UserRole.LEARNER });
    if (query.goal) {
      queryBuilder.andWhere('user.goal = :goal', { goal: query.goal });
    }
    if (query.locked !== undefined) {
      queryBuilder.andWhere('user.locked = :locked', { locked: query.locked });
    }
    if (query.search) {
      queryBuilder.andWhere('user.email LIKE :search', { search: `%${query.search}%` });
    }
    const todayInVietnam = vietnamDateKey(new Date());
    const loginDate = "DATE(CONVERT_TZ(user.lastLoginAt, @@session.time_zone, '+07:00'))";
    if (query.neverLoggedIn === true) queryBuilder.andWhere('user.lastLoginAt IS NULL');
    else if (query.neverLoggedIn === false) queryBuilder.andWhere('user.lastLoginAt IS NOT NULL');
    if (query.exactInactiveDays !== undefined) {
      const targetDate = shiftDateKey(todayInVietnam, -query.exactInactiveDays);
      queryBuilder.andWhere(`${loginDate} = :exactLoginDate`, { exactLoginDate: targetDate });
    }
    if (query.minInactiveDays !== undefined) {
      const latestLoginDate = shiftDateKey(todayInVietnam, -query.minInactiveDays);
      queryBuilder.andWhere(`${loginDate} <= :latestLoginDate`, { latestLoginDate });
    }

    const [items, total] = await queryBuilder
      .select(['user.id', 'user.email', 'user.role', 'user.goal', 'user.locked', 'user.createdAt', 'user.lastLoginAt'])
      .orderBy('user.createdAt', 'DESC')
      .addOrderBy('user.id', 'ASC')
      .skip((current - 1) * pageSize)
      .take(pageSize)
      .getManyAndCount();

    const [allLearners, lockedLearners] = await Promise.all([
      this.usersRepository.count({ where: { role: UserRole.LEARNER } }),
      this.usersRepository.count({
        where: { role: UserRole.LEARNER, locked: true },
      }),
    ]);

    return {
      items: items.map((user) => ({
        id: user.id,
        email: user.email,
        role: user.role,
        goal: user.goal,
        locked: user.locked,
        createdAt: user.createdAt,
        lastLoginAt: user.lastLoginAt,
        daysSinceLogin: user.lastLoginAt
          ? Math.max(0, daysBetweenDateKeys(vietnamDateKey(user.lastLoginAt), todayInVietnam))
          : null,
      })),
      meta: { current, pageSize, total },
      summary: {
        total: allLearners,
        active: allLearners - lockedLearners,
        locked: lockedLearners,
      },
    };
  }

  async setLocked(
    id: string,
    locked: boolean,
  ): Promise<{ id: string; locked: boolean }> {
    const user = await this.findById(id);
    if (!user) {
      throw new NotFoundException('USER_NOT_FOUND');
    }
    // Avoid locking admins out of the system.
    if (user.role === UserRole.ADMIN) {
      throw new ForbiddenException('CANNOT_LOCK_ADMIN');
    }

    await this.usersRepository.update(id, { locked });
    return { id, locked };
  }
}
