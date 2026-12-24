import { Controller, Get, MessageEvent, NotFoundException, Param, Req, Sse, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { Observable } from 'rxjs';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeService } from './realtime.service';

type AuthenticatedRequest = Request & { user: { id: string } };

@Controller('projects/:projectId/realtime')
@UseGuards(JwtAuthGuard)
export class RealtimeController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
  ) {}

  @Get('health')
  health() {
    return { transport: 'server-sent-events', status: 'available' };
  }

  @Sse('events')
  async events(
    @Req() req: AuthenticatedRequest,
    @Param('projectId') projectId: string,
  ): Promise<Observable<MessageEvent>> {
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, ownerId: req.user.id },
      select: { id: true },
    });
    if (!project) throw new NotFoundException('Project not found');
    return this.realtime.stream(projectId);
  }
}
