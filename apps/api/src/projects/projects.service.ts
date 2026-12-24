import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { CreateProjectDto, UpdateProjectDto } from './dto';

@Injectable()
export class ProjectsService {
  constructor(private readonly prisma: PrismaService) {}

  list(ownerId: string) {
    return this.prisma.project.findMany({
      where: { ownerId },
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
      where: { id, ownerId },
      select: { id: true, name: true, slug: true, description: true, createdAt: true, updatedAt: true },
    });
    if (!project) throw new NotFoundException('Project not found');
    return project;
  }

  async update(ownerId: string, id: string, input: UpdateProjectDto) {
    await this.get(ownerId, id);
    return this.prisma.project.update({
      where: { id },
      data: input,
      select: { id: true, name: true, slug: true, description: true, createdAt: true, updatedAt: true },
    });
  }

  async remove(ownerId: string, id: string) {
    await this.get(ownerId, id);
    await this.prisma.project.delete({ where: { id } });
    return { deleted: true };
  }

  async createApiKey(ownerId: string, projectId: string, name: string) {
    await this.get(ownerId, projectId);
    const secret = `nexa_${randomBytes(32).toString('base64url')}`;
    const secretHash = createHash('sha256').update(secret).digest('hex');
    const key = await this.prisma.apiKey.create({
      data: { projectId, name, prefix: secret.slice(0, 12), secretHash },
      select: { id: true, name: true, prefix: true, createdAt: true },
    });
    return { ...key, secret, warning: 'Copy this secret now. It cannot be retrieved again.' };
  }

  async listApiKeys(ownerId: string, projectId: string) {
    await this.get(ownerId, projectId);
    return this.prisma.apiKey.findMany({
      where: { projectId },
      orderBy: { createdAt: 'desc' },
      select: { id: true, name: true, prefix: true, lastUsedAt: true, expiresAt: true, revokedAt: true, createdAt: true },
    });
  }

  async revokeApiKey(ownerId: string, projectId: string, keyId: string) {
    await this.get(ownerId, projectId);
    const key = await this.prisma.apiKey.findFirst({ where: { id: keyId, projectId } });
    if (!key) throw new NotFoundException('API key not found');
    await this.prisma.apiKey.update({ where: { id: keyId }, data: { revokedAt: new Date() } });
    return { revoked: true };
  }

  private isUniqueError(error: unknown): boolean {
    return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
  }
}
