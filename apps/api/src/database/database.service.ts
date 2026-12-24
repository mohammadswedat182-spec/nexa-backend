import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeService } from '../realtime/realtime.service';

const MAX_DOCUMENT_BYTES = 256 * 1024;
const DEFAULT_PAGE_SIZE = 25;
const MAX_PAGE_SIZE = 100;

@Injectable()
export class DatabaseService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
 ) {}

  async list(ownerId: string, projectId: string, collection: string, rawLimit?: string) {
    await this.assertProject(ownerId, projectId);
    this.assertCollection(collection);
    const take = this.parseLimit(rawLimit);
    return this.prisma.dataDocument.findMany({
      where: { projectId, collection },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take,
      select: { id: true, collection: true, data: true, createdAt: true, updatedAt: true },
    });
  }

  async create(ownerId: string, projectId: string, collection: string, data: Record<string, unknown>) {
    await this.assertProject(ownerId, projectId);
    this.assertCollection(collection);
    const safeData = this.validateData(data);
    const reserved = await this.prisma.$executeRaw`UPDATE "Project" SET "documentCount" = "documentCount" + 1 WHERE "id" = ${projectId} AND "documentCount" < "maxDocuments"`;
    if (reserved !== 1) throw new BadRequestException('Project document quota has been reached');
    let document;
    try {
      document = await this.prisma.dataDocument.create({
        data: { projectId, collection, data: safeData },
        select: { id: true, collection: true, data: true, createdAt: true, updatedAt: true },
      });
    } catch (error) {
      await this.prisma.$executeRaw`UPDATE "Project" SET "documentCount" = GREATEST("documentCount" - 1, 0) WHERE "id" = ${projectId}`;
      throw error;
    }
    this.realtime.publish({ projectId, collection, operation: 'created', documentId: document.id, document });
    return document;
  }

  async get(ownerId: string, projectId: string, collection: string, documentId: string) {
    await this.assertProject(ownerId, projectId);
    this.assertCollection(collection);
    const document = await this.prisma.dataDocument.findFirst({
      where: { id: documentId, projectId, collection },
      select: { id: true, collection: true, data: true, createdAt: true, updatedAt: true },
    });
    if (!document) throw new NotFoundException('Document not found');
    return document;
  }

  async update(ownerId: string, projectId: string, collection: string, documentId: string, data: Record<string, unknown>) {
    await this.assertProject(ownerId, projectId);
    this.assertCollection(collection);
    const safeData = this.validateData(data);
    const result = await this.prisma.dataDocument.updateMany({
      where: { id: documentId, projectId, collection },
      data: { data: safeData },
    });
    if (result.count !== 1) throw new NotFoundException('Document not found');
    const document = await this.get(ownerId, projectId, collection, documentId);
    this.realtime.publish({ projectId, collection, operation: 'updated', documentId, document });
    return document;
  }

  async remove(ownerId: string, projectId: string, collection: string, documentId: string) {
    await this.assertProject(ownerId, projectId);
    this.assertCollection(collection);
    await this.prisma.$transaction(async (tx) => {
      const result = await tx.dataDocument.deleteMany({
        where: { id: documentId, projectId, collection },
      });
      if (result.count !== 1) throw new NotFoundException('Document not found');
      await tx.$executeRaw`UPDATE "Project" SET "documentCount" = GREATEST("documentCount" - 1, 0) WHERE "id" = ${projectId}`;
    });
    this.realtime.publish({ projectId, collection, operation: 'deleted', documentId });
    return { deleted: true };
  }

  private async assertProject(ownerId: string, projectId: string) {
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, OR: [{ ownerId }, { members: { some: { userId: ownerId } } }] },
      select: { id: true },
    });
    if (!project) throw new NotFoundException('Project not found');
  }

  private assertCollection(collection: string) {
    if (!/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/.test(collection)) {
      throw new BadRequestException('Collection names must start with a letter and contain only letters, numbers, _ or -');
    }
  }

  private validateData(data: Record<string, unknown>): Prisma.InputJsonValue {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new BadRequestException('Document data must be a JSON object');
    }
    let serialized: string;
    try {
      serialized = JSON.stringify(data);
    } catch {
      throw new BadRequestException('Document data must be valid JSON');
    }
    if (Buffer.byteLength(serialized, 'utf8') > MAX_DOCUMENT_BYTES) {
      throw new BadRequestException('Document data exceeds the 256 KB limit');
    }
    return JSON.parse(serialized) as Prisma.InputJsonValue;
  }

  private parseLimit(rawLimit?: string) {
    if (rawLimit === undefined) return DEFAULT_PAGE_SIZE;
    if (!/^[1-9][0-9]*$/.test(rawLimit)) throw new BadRequestException('limit must be an integer between 1 and 100');
    const limit = Number(rawLimit);
    if (!Number.isSafeInteger(limit) || limit > MAX_PAGE_SIZE) {
      throw new BadRequestException('limit must be an integer between 1 and 100');
    }
    return limit;
  }
}
