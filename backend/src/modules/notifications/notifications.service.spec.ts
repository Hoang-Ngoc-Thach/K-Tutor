import { NotFoundException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { MailService } from '../mail/mail.service';
import { User, UserRole } from '../users/entities/user.entity';
import { CreateNotificationDto } from './dto/create-notification.dto';
import { UserNotification } from './entities/user-notification.entity';
import { NotificationsService } from './notifications.service';

describe('NotificationsService.create', () => {
  const users = [
    { id: 'user-1', email: 'one@example.com', role: UserRole.LEARNER },
    { id: 'user-2', email: 'two@example.com', role: UserRole.LEARNER },
  ] as User[];
  let notificationRepository: Repository<UserNotification>;
  let userRepository: Repository<User>;
  let saveNotifications: jest.Mock;
  let findUsers: jest.Mock;
  let findOneUser: jest.Mock;
  let mailService: jest.Mocked<MailService>;
  let service: NotificationsService;

  beforeEach(() => {
    saveNotifications = jest.fn(async (value: UserNotification[]) => value);
    notificationRepository = {
      create: jest.fn((value: Partial<UserNotification>) => value as UserNotification),
      save: saveNotifications,
    } as unknown as Repository<UserNotification>;
    findUsers = jest.fn(async () => users);
    findOneUser = jest.fn(async () => users[0]);
    userRepository = { find: findUsers, findOne: findOneUser } as unknown as Repository<User>;
    mailService = { send: jest.fn().mockResolvedValue(undefined) } as unknown as jest.Mocked<MailService>;
    service = new NotificationsService(
      notificationRepository as Repository<UserNotification>,
      userRepository as Repository<User>,
      mailService,
    );
  });

  it('defaults to in-app and retains notification records for existing clients', async () => {
    const result = await service.create({ title: 'Title', body: 'Body' } as CreateNotificationDto);
    expect(result).toEqual({ sentInApp: 2, sentEmail: 0, failedEmail: 0 });
    expect(saveNotifications).toHaveBeenCalledTimes(1);
    expect(mailService.send).not.toHaveBeenCalled();
  });

  it('sends selected email and in-app channels independently', async () => {
    mailService.send.mockRejectedValueOnce(new Error('SMTP unavailable'));
    const result = await service.create({ title: 'Title', body: 'Body', channels: ['in_app', 'email'] } as CreateNotificationDto);
    expect(result).toEqual({ sentInApp: 2, sentEmail: 1, failedEmail: 1 });
    expect(saveNotifications).toHaveBeenCalledTimes(1);
    expect(mailService.send).toHaveBeenCalledTimes(2);
    expect(findUsers).toHaveBeenCalledWith(expect.objectContaining({ select: { id: true, email: true } }));
  });

  it('rejects a missing single learner', async () => {
    findOneUser.mockResolvedValueOnce(null);
    await expect(service.create({ title: 'Title', body: 'Body', userId: 'missing' } as CreateNotificationDto))
      .rejects.toBeInstanceOf(NotFoundException);
  });
});
