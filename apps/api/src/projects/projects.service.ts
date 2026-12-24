import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { CreateProjectDto, UpdateProjectDto } from './dto';

@Injectable()
export class ProjectsService {
  constructor(private readonly prisma: PrismaService) {}

  list(ownerId: string) {
    return this.prisma.project.findMany({
      where: { OR: [{ ownerId }, { members: { some: { userId: ownerId } } }] },
      orderBy: { createdAt: 'desc' },
      select: { id: true, name: true, slug: true, description: true, createdAt: true, updatedAt: true },
    });
  }

  async create(ownerId: string, input: CreateProjectDto) {
    try {
      return await this.prisma.project.create({
        data: { ...input, ownerId },
        select: { id: true, name: true, slug: true, description: true, createdAt: true, updatedAt: true },
      });
    } catch (error) {
      if (this.isUniqueError(error)) throw new ConflictException('A project with this slug already exists');
      throw error;
    }
  }

  async get(ownerId: string, id: string) {
    const project = await this.prisma.project.findFirst({
      where: { id, OR: [{ ownerId }, { members: { some: { userId: ownerId } } }] },
      select: { id: true, name: true, slug: true, description: true, createdAt: true, updatedAt: true },
    });
    if (!project) throw new NotFoundException('Project not found');
    return project;
  }

  async update(ownerId: string, id: string, input: UpdateProjectDto) {
    await this.requireOwner(ownerId, id);
    return this.prisma.project.update({
      where: { id },
      data: input,
      select: { id: true, name: true, slug: true, description: true, createdAt: true, updatedAt: true },
    });
  }

  async remove(ownerId: string, id: string) {
    await this.requireOwner(ownerId, id);
    await this.prisma.project.delete({ where: { id } });
    return { deleted: true };
  }

  async createApiKey(ownerId: string, projectId: string, name: string) {
    await this.requireOwner(ownerId, projectId);
    const secret = `nexa_${randomBytes(32).toString('base64url')}`;
    const secretHash = createHash('sha256').update(secret).digest('hex');
    const key = await this.prisma.apiKey.create({
      data: { projectId, name, prefix: secret.slice(0, 12), secretHash },
      select: { id: true, name: true, prefix: true, createdAt: true },
    });
    return { ...key, secret, warning: 'Copy this secret now. It cannot be retrieved again.' };
  }

  async listApiKeys(ownerId: string, projectId: string) {
    await this.requireOwner(ownerId, projectId);
    return this.prisma.apiKey.findMany({
      where: { projectId },
      orderBy: { createdAt: 'desc' },
      select: { id: true, name: true, prefix: true, lastUsedAt: true, expiresAt: true, revokedAt: true, createdAt: true },
    });
  }

  async revokeApiKey(ownerId: string, projectId: string, keyId: string) {
    await this.requireOwner(ownerId, projectId);
    const key = await this.prisma.apiKey.findFirst({ where: { id: keyId, projectId } });
    if (!key) throw new NotFoundException('API key not found');
    await this.prisma.apiKey.update({ where: { id: keyId }, data: { revokedAt: new Date() } });
    return { revoked: true };
  }

  async listMembers(actorId: string, projectId: string) {
    await this.requireProjectAccess(actorId, projectId);
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { owner: { select: { id: true, email: true } } },
    });
    if (!project) throw new NotFoundException('Project not found');
    const members = await this.prisma.projectMember.findMany({
      where: { projectId },
      orderBy: { createdAt: 'asc' },
      select: { id: true, role: true, createdAt: true, user: { select: { id: true, email: true } } },
    });
    return [{ id: project.owner.id, email: project.owner.email, role: 'OWNER' }, ...members.map((m) => ({ ...m.user, membershipId: m.id, role: m.role, createdAt: m.createdAt }))];
  }

  async addMember(actorId: string, projectId: string, email: string, role: 'ADMIN' | 'MEMBER') {
    const actor = await this.requireManager(actorId, projectId);
    if (actor.role !== 'OWNER' && role === 'ADMIN') throw new ConflictException('Only the project owner can assign the ADMIN role');
    const normalizedEmail = email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email: normalizedEmail }, select: { id: true, email: true } });
    if (!user) throw new NotFoundException('User account not found. The invited user must register first.');
    const project = await this.prisma.project.findUnique({ where: { id: projectId }, select: { ownerId: true } });
    if (!project) throw new NotFoundException('Project not found');
    if (user.id === project.ownerId) throw new ConflictException('The project owner already has full access');
    const existing = await this.prisma.projectMember.findUnique({ where: { projectId_userId: { projectId, userId: user.id } }, select: { role: true } });
    if (actor.role !== 'OWNER' && existing?.role === 'ADMIN') throw new ConflictException('Only the project owner can change an admin role');
    const member = await this.prisma.projectMember.upsert({
      where: { projectId_userId: { projectId, userId: user.id } },
      create: { projectId, userId: user.id, role },
      update: { role },
      select: { id: true, role: true, createdAt: true, user: { select: { id: true, email: true } } },
    });
    return { ...member.user, membershipId: member.id, role: member.role, createdAt: member.createdAt };
  }

  async removeMember(actorId: string, projectId: string, userId: string) {
    const actor = await this.requireManager(actorId, projectId);
    const project = await this.prisma.project.findUnique({ where: { id: projectId }, select: { ownerId: true } });
    if (!project) throw new NotFoundException('Project not found');
    if (userId === project.ownerId) throw new ConflictException('The project owner cannot be removed');
    const target = await this.prisma.projectMember.findUnique({ where: { projectId_userId: { projectId, userId } } });
    if (!target) throw new NotFoundException('Project member not found');
    if (target.role === 'ADMIN' && actor.role !== 'OWNER') throw new ConflictException('Only the project owner can remove an admin');
    await this.prisma.projectMember.delete({ where: { projectId_userId: { projectId, userId } } });
    return { removed: true };
  }

  private async requireOwner(actorId: string, projectId: string) {
    const project = await this.prisma.project.findFirst({ where: { id: projectId, ownerId: actorId }, select: { id: true } });
    if (!project) throw new NotFoundException('Project not found');
  }

  private async requireProjectAccess(actorId: string, projectId: string) {
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, OR: [{ ownerId: actorId }, { members: { some: { userId: actorId } } }] },
      select: { id: true },
    });
    if (!project) throw new NotFoundException('Project not found');
  }

  private async requireManager(actorId: string, projectId: string): Promise<{ role: 'OWNER' | 'ADMIN' | 'MEMBER' }> {
    const project = await this.prisma.project.findUnique({ where: { id: projectId }, select: { ownerId: true } });
    if (!project) throw new NotFoundException('Project not found');
    if (project.ownerId === actorId) return { role: 'OWNER' };
    const membership = await this.prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId: actorId } },
      select: { role: true },
    });
    if (membership?.role !== 'ADMIN') throw new NotFoundException('Project not found');
    return { role: membership.role };
  }

  private isUniqueError(error: unknown): boolean {
    return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
  }
}
