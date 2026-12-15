import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { User, UserRole } from '../users/entities/user.entity';
import { CreateNotificationDto } from './dto/create-notification.dto';
import { MarkNotificationReadDto } from './dto/mark-notification-read.dto';
import { UserNotification } from './entities/user-notification.entity';

@Injectable()
export class NotificationsService {
  constructor(
    @InjectRepository(UserNotification) private readonly notificationRepository: Repository<UserNotification>,
    @InjectRepository(User) private readonly userRepository: Repository<User>,
  ) {}

  async create(dto: CreateNotificationDto) {
    let recipients: User[];
    if (dto.userIds?.length) {
      recipients = await this.userRepository.find({
        where: { id: In(dto.userIds), role: UserRole.LEARNER },
      });
    } else if (dto.userId) {
      const user = await this.userRepository.findOne({ where: { id: dto.userId, role: UserRole.LEARNER } });
      if (!user) throw new NotFoundException('LEARNER_NOT_FOUND');
      recipients = [user];
    } else {
      recipients = await this.userRepository.find({ where: { role: UserRole.LEARNER }, select: { id: true } });
    }

    if (recipients.length) {
      await this.notificationRepository.save(recipients.map(({ id }) => this.notificationRepository.create({
        userId: id,
        title: dto.title,
        body: dto.body,
      })));
    }
    return { sentCount: recipients.length };
  }

  async findAdminHistory() {
    const notifications = await this.notificationRepository.find({
      relations: { user: true },
      select: { id: true, userId: true, title: true, body: true, isRead: true, reaction: true, createdAt: true, user: { email: true } },
      order: { createdAt: 'DESC' },
      take: 300,
    });
    return notifications.map(({ id, userId, title, body, isRead, reaction, createdAt, user }) => ({
      id, userId, user: { email: user?.email ?? '' }, title, body, isRead, reaction, createdAt,
    }));
  }

  async findForLearner(userId: string) {
    const [items, unreadCount] = await Promise.all([
      this.notificationRepository.find({ where: { userId }, order: { createdAt: 'DESC' }, take: 30 }),
      this.notificationRepository.count({ where: { userId, isRead: false } }),
    ]);
    return { items, unreadCount };
  }

  async markRead(userId: string, id: string, dto: MarkNotificationReadDto) {
    const update: Partial<UserNotification> = { isRead: true, readAt: new Date() };
    if (dto.reaction !== undefined) update.reaction = dto.reaction;
    const result = await this.notificationRepository.update({ id, userId }, update);
    if (!result.affected) throw new NotFoundException('NOTIFICATION_NOT_FOUND');
    return this.notificationRepository.findOneBy({ id, userId });
  }
}
