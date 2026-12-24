import {
  BadRequestException, Injectable, InternalServerErrorException, NotFoundException,
} from '@nestjs/common';
import { Client } from 'minio';
import { randomUUID } from 'node:crypto';
import { basename } from 'node:path';
import { PrismaService } from '../prisma/prisma.service';
import { MAX_STORAGE_FILE_BYTES } from './storage.constants';

const DEFAULT_BUCKET = 'nexa-local';

type UploadedStorageFile = { originalname: string; mimetype: string; size: number; buffer: Buffer };

@Injectable()
export class StorageService {
  private readonly client: Client;
  private readonly bucket: string;
  private bucketReady?: Promise<void>;

  constructor(private readonly prisma: PrismaService) {
    const endpoint = new URL(process.env.S3_ENDPOINT ?? 'http://localhost:9000');
    this.bucket = process.env.S3_BUCKET ?? DEFAULT_BUCKET;
    this.client = new Client({
      endPoint: endpoint.hostname,
      port: Number(endpoint.port || (endpoint.protocol === 'https:' ? 443 : 80)),
      useSSL: endpoint.protocol === 'https:',
      accessKey: process.env.S3_ACCESS_KEY ?? '',
      secretKey: process.env.S3_SECRET_KEY ?? '',
    });
  }

  async list(ownerId: string, projectId: string) {
    await this.assertProject(ownerId, projectId);
    return this.prisma.storageObject.findMany({
      where: { projectId },
      orderBy: { createdAt: 'desc' },
      select: { id: true, filename: true, contentType: true, size: true, createdAt: true },
    });
  }

  async upload(ownerId: string, projectId: string, file?: UploadedStorageFile) {
    await this.assertProject(ownerId, projectId);
    if (!file?.buffer || !Buffer.isBuffer(file.buffer)) throw new BadRequestException('Choose a file to upload');
    if (file.size < 1 || file.size > MAX_STORAGE_FILE_BYTES || file.buffer.length !== file.size) {
      throw new BadRequestException('Files must be between 1 byte and the configured upload limit');
    }
    const filename = basename(file.originalname.replace(/\\/g, '/')).replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 255);
    if (!filename) throw new BadRequestException('Invalid file name');
    // Multipart Content-Type is client-controlled; serve uploads as opaque binary data.
    const contentType = 'application/octet-stream';
    const objectKey = `${projectId}/${randomUUID()}`;

    await this.ensureBucket();
    const reserved = await this.prisma.$executeRaw`UPDATE "Project" SET "storageBytes" = "storageBytes" + ${file.size}, "storageFileCount" = "storageFileCount" + 1 WHERE "id" = ${projectId} AND "storageBytes" + ${file.size} <= "maxStorageBytes" AND "storageFileCount" < "maxStorageFiles"`;
    if (reserved !== 1) throw new BadRequestException('Project storage quota has been reached');
    try {
      await this.client.putObject(this.bucket, objectKey, file.buffer, file.size, { 'Content-Type': contentType });
      try {
        const record = await this.prisma.storageObject.create({
          data: { projectId, objectKey, filename, contentType, size: file.size },
          select: { id: true, filename: true, contentType: true, size: true, createdAt: true },
        });
        return record;
      } catch (error) {
        await this.client.removeObject(this.bucket, objectKey).catch(() => undefined);
        throw error;
      }
    } catch (error) {
      await this.prisma.$executeRaw`UPDATE "Project" SET "storageBytes" = GREATEST("storageBytes" - ${file.size}, 0), "storageFileCount" = GREATEST("storageFileCount" - 1, 0) WHERE "id" = ${projectId}`;
      if (error instanceof BadRequestException) throw error;
      throw new InternalServerErrorException('File upload failed');
    }
  }

  async download(ownerId: string, projectId: string, fileId: string) {
    await this.assertProject(ownerId, projectId);
    const record = await this.prisma.storageObject.findFirst({
      where: { id: fileId, projectId },
      select: { objectKey: true, contentType: true },
    });
    if (!record) return null;
    try {
      const stream = await this.client.getObject(this.bucket, record.objectKey);
      return { stream, contentType: record.contentType };
    } catch {
      throw new NotFoundException('Stored file not found');
    }
  }

  async remove(ownerId: string, projectId: string, fileId: string) {
    await this.assertProject(ownerId, projectId);
    const record = await this.prisma.storageObject.findFirst({
      where: { id: fileId, projectId },
      select: { id: true, objectKey: true },
    });
    if (!record) throw new NotFoundException('File not found');
    try {
      await this.client.removeObject(this.bucket, record.objectKey);
      await this.prisma.storageObject.delete({ where: { id: record.id } });
      await this.prisma.$executeRaw`UPDATE "Project" SET "storageBytes" = GREATEST("storageBytes" - (SELECT "size" FROM "StorageObject" WHERE "id" = ${record.id}), 0), "storageFileCount" = GREATEST("storageFileCount" - 1, 0) WHERE "id" = ${projectId}`.catch(() => undefined);
      return { deleted: true };
    } catch {
      throw new InternalServerErrorException('File deletion failed');
    }
  }

  private async assertProject(ownerId: string, projectId: string) {
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, OR: [{ ownerId }, { members: { some: { userId: ownerId } } }] },
      select: { id: true },
    });
    if (!project) throw new NotFoundException('Project not found');
  }

  private async ensureBucket() {
    if (!this.bucketReady) {
      this.bucketReady = (async () => {
        try {
          if (!(await this.client.bucketExists(this.bucket))) await this.client.makeBucket(this.bucket);
        } catch (error) {
          this.bucketReady = undefined;
          throw error;
        }
      })();
    }
    await this.bucketReady;
  }
}
