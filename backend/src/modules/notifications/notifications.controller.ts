import { Controller, Get, Param, ParseUUIDPipe, Patch, Req, UseGuards, Body } from '@nestjs/common';
import { ResponseMessage } from '../../decorator/customize';
import { JwtAuthGuard } from '../auth/guard/jwt-auth.guard';
import { AuthUser } from '../auth/strategy/jwt.strategy';
import { MarkNotificationReadDto } from './dto/mark-notification-read.dto';
import { NotificationsService } from './notifications.service';

@Controller('notifications')
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  @ResponseMessage('Get notifications successfully')
  findMine(@Req() req: { user: AuthUser }) {
    return this.notificationsService.findForLearner(req.user.id);
  }

  @Patch(':id/read')
  @ResponseMessage('Mark notification as read successfully')
  markRead(@Req() req: { user: AuthUser }, @Param('id', ParseUUIDPipe) id: string, @Body() dto: MarkNotificationReadDto) {
    return this.notificationsService.markRead(req.user.id, id, dto);
  }
}
