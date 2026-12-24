import {
  Controller, Delete, Get, NotFoundException, Param, Post, Req, StreamableFile,
  UploadedFile, UseGuards, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request } from 'express';
import { ProjectAccessGuard } from '../auth/project-access.guard';
import { StorageService } from './storage.service';
import { MAX_STORAGE_FILE_BYTES } from './storage.constants';

type AuthenticatedRequest = Request & { user: { id: string } };
type UploadedStorageFile = { originalname: string; mimetype: string; size: number; buffer: Buffer };

@Controller('projects/:projectId/storage')
@UseGuards(ProjectAccessGuard)
export class StorageController {
  constructor(private readonly storage: StorageService) {}

  @Get()
  list(@Req() req: AuthenticatedRequest, @Param('projectId') projectId: string) {
    return this.storage.list(req.user.id, projectId);
  }

  @Post()
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_STORAGE_FILE_BYTES, files: 1 } }))
  upload(
    @Req() req: AuthenticatedRequest,
    @Param('projectId') projectId: string,
    @UploadedFile() file?: UploadedStorageFile,
  ) {
    return this.storage.upload(req.user.id, projectId, file);
  }

  @Get(':fileId/download')
  async download(
    @Req() req: AuthenticatedRequest,
    @Param('projectId') projectId: string,
    @Param('fileId') fileId: string,
  ) {
    const result = await this.storage.download(req.user.id, projectId, fileId);
    if (!result) throw new NotFoundException('File not found');
    return new StreamableFile(result.stream, {
      type: result.contentType,
      disposition: 'attachment; filename="download"',
    });
  }

  @Delete(':fileId')
  remove(
    @Req() req: AuthenticatedRequest,
    @Param('projectId') projectId: string,
    @Param('fileId') fileId: string,
  ) {
    return this.storage.remove(req.user.id, projectId, fileId);
  }
}
