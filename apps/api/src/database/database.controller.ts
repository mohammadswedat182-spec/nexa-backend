import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { ProjectAccessGuard } from '../auth/project-access.guard';
import { DatabaseService } from './database.service';
import { WriteDocumentDto } from './dto';

type AuthenticatedRequest = Request & { user: { id: string } };

@Controller('projects/:projectId/data')
@UseGuards(ProjectAccessGuard)
export class DatabaseController {
  constructor(private readonly database: DatabaseService) {}

  @Get(':collection')
  list(
    @Req() req: AuthenticatedRequest,
    @Param('projectId') projectId: string,
    @Param('collection') collection: string,
    @Query('limit') limit?: string,
  ) {
    return this.database.list(req.user.id, projectId, collection, limit);
  }

  @Post(':collection')
  create(
    @Req() req: AuthenticatedRequest,
    @Param('projectId') projectId: string,
    @Param('collection') collection: string,
    @Body() body: WriteDocumentDto,
  ) {
    return this.database.create(req.user.id, projectId, collection, body.data);
  }

  @Get(':collection/:documentId')
  get(
    @Req() req: AuthenticatedRequest,
    @Param('projectId') projectId: string,
    @Param('collection') collection: string,
    @Param('documentId') documentId: string,
  ) {
    return this.database.get(req.user.id, projectId, collection, documentId);
  }

  @Patch(':collection/:documentId')
  update(
    @Req() req: AuthenticatedRequest,
    @Param('projectId') projectId: string,
    @Param('collection') collection: string,
    @Param('documentId') documentId: string,
    @Body() body: WriteDocumentDto,
  ) {
    return this.database.update(req.user.id, projectId, collection, documentId, body.data);
  }

  @Delete(':collection/:documentId')
  remove(
    @Req() req: AuthenticatedRequest,
    @Param('projectId') projectId: string,
    @Param('collection') collection: string,
    @Param('documentId') documentId: string,
  ) {
    return this.database.remove(req.user.id, projectId, collection, documentId);
  }
}
