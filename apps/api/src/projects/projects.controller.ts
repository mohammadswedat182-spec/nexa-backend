import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { AdminKeyGuard } from './admin-key.guard';
import { CreateProjectDto, UpdateProjectDto } from './dto';
import { ProjectsService } from './projects.service';

@Controller('projects')
@UseGuards(AdminKeyGuard)
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  @Get()
  list() {
    return this.projects.list();
  }

  @Post()
  create(@Body() body: CreateProjectDto) {
    return this.projects.create(body);
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.projects.get(id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() body: UpdateProjectDto) {
    return this.projects.update(id, body);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.projects.remove(id);
  }

  @Get(':id/keys')
  listKeys(@Param('id') id: string) {
    return this.projects.listApiKeys(id);
  }

  @Post(':id/keys')
  createKey(@Param('id') id: string, @Body('name') name: string) {
    return this.projects.createApiKey(id, typeof name === 'string' && name.trim() ? name.trim() : 'Default key');
  }

  @Delete(':id/keys/:keyId')
  revokeKey(@Param('id') id: string, @Param('keyId') keyId: string) {
    return this.projects.revokeApiKey(id, keyId);
  }
}
