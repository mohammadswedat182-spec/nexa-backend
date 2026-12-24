import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash } from 'node:crypto';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';

type AccessPayload = { sub: string; typ: 'access' };
type ProjectRequest = Request & { user?: { id: string } };

@Injectable()
export class ProjectAccessGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService, private readonly jwt: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<ProjectRequest>();
    const header = request.headers.authorization ?? '';
    if (!header.startsWith('Bearer ')) throw new UnauthorizedException('Bearer token required');
    const token = header.slice(7).trim();
    const rawProjectId = request.params.projectId;
    const projectId = Array.isArray(rawProjectId) ? rawProjectId[0] : rawProjectId;
    if (!token || !projectId) throw new UnauthorizedException('Project token and project ID are required');

    if (token.startsWith('nexa_')) {
      const secretHash = createHash('sha256').update(token).digest('hex');
      const key = await this.prisma.apiKey.findFirst({
        where: {
          secretHash,
          projectId,
          revokedAt: null,
          OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
        },
        select: { id: true },
      });
      if (!key) throw new UnauthorizedException('Invalid or expired project API key');
      const project = await this.prisma.project.findUnique({
        where: { id: projectId },
        select: { ownerId: true },
      });
      if (!project) throw new UnauthorizedException('Project not found');
      await this.prisma.apiKey.update({ where: { id: key.id }, data: { lastUsedAt: new Date() } });
      request.user = { id: project.ownerId };
      return true;
    }

    const secret = process.env.JWT_ACCESS_SECRET;
    if (!secret || secret.length < 32) throw new UnauthorizedException('JWT access secret is not configured');
    try {
      const payload = await this.jwt.verifyAsync<AccessPayload>(token, { secret });
      if (payload.typ !== 'access' || typeof payload.sub !== 'string') throw new Error('Invalid access token');
      const project = await this.prisma.project.findFirst({
        where: { id: projectId, OR: [{ ownerId: payload.sub }, { members: { some: { userId: payload.sub } } }] },
        select: { id: true },
      });
      if (!project) throw new Error('User is not a member of this project');
      request.user = { id: payload.sub };
      return true;
    } catch {
      throw new UnauthorizedException('Invalid or expired project access token');
    }
  }
}
