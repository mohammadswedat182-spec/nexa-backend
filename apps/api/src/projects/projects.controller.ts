import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CreateProjectDto, UpdateProjectDto, UpdateProjectLimitsDto } from './dto';
import { AcceptInvitationDto, CreateInvitationDto } from './dto/invitation.dto';
import { ProjectsService } from './projects.service';

type AuthenticatedRequest = Request & { user: { id: string } };

@Controller('projects')
@UseGuards(JwtAuthGuard)
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  @Get()
  list(@Req() req: AuthenticatedRequest) {
    return this.projects.list(req.user.id);
  }

  @Post()
  create(@Req() req: AuthenticatedRequest, @Body() body: CreateProjectDto) {
    return this.projects.create(req.user.id, body);
  }

  @Get(':id')
  get(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.projects.get(req.user.id, id);
  }

  @Patch(':id')
  update(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() body: UpdateProjectDto) {
    return this.projects.update(req.user.id, id, body);
  }

  @Delete(':id')
  remove(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.projects.remove(req.user.id, id);
  }

  @Get(':id/members')
  listMembers(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.projects.listMembers(req.user.id, id);
  }

  @Post(':id/members')
  addMember(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() body: { email: string; role?: 'ADMIN' | 'MEMBER' }) {
    return this.projects.addMember(req.user.id, id, body.email, body.role === 'ADMIN' ? 'ADMIN' : 'MEMBER');
  }

  @Delete(':id/members/:userId')
  removeMember(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Param('userId') userId: string) {
    return this.projects.removeMember(req.user.id, id, userId);
  }

  @Post(':id/invitations')
  createInvitation(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() body: CreateInvitationDto) {
    return this.projects.createInvitation(req.user.id, id, body.email, body.role ?? 'MEMBER');
  }

  @Get(':id/invitations')
  listInvitations(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.projects.listInvitations(req.user.id, id);
  }

  @Post(':id/invitations/:invitationId/resend')
  resendInvitation(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Param('invitationId') invitationId: string) {
    return this.projects.resendInvitation(req.user.id, id, invitationId);
  }

  @Delete(':id/invitations/:invitationId')
  revokeInvitation(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Param('invitationId') invitationId: string) {
    return this.projects.revokeInvitation(req.user.id, id, invitationId);
  }

  @Post('invitations/accept')
  acceptInvitation(@Req() req: AuthenticatedRequest, @Body() body: AcceptInvitationDto) {
    return this.projects.acceptInvitation(req.user.id, body.token);
  }

  @Get('plans/catalog')
  getPlanCatalog() {
    return this.projects.getPlanCatalog();
  }

  @Get(':id/subscription')
  getProjectSubscription(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.projects.getProjectSubscription(req.user.id, id);
  }

  @Get(':id/invoices')
  listProjectInvoices(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.projects.listProjectInvoices(req.user.id, id);
  }

  @Get(':id/plan')
  getProjectPlan(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.projects.getProjectPlan(req.user.id, id);
  }

  @Patch(':id/limits')
  updateLimits(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() body: UpdateProjectLimitsDto) {
    return this.projects.updateLimits(req.user.id, id, body);
  }

  @Get(':id/usage')
  getUsage(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.projects.getUsage(req.user.id, id);
  }

  @Get(':id/audit-logs')
  listAuditLogs(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.projects.listAuditLogs(req.user.id, id);
  }

  @Get(':id/keys')
  listKeys(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.projects.listApiKeys(req.user.id, id);
  }

  @Post(':id/keys')
  createKey(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body('name') name: string) {
    return this.projects.createApiKey(req.user.id, id, typeof name === 'string' && name.trim() ? name.trim() : 'Default key');
  }

  @Delete(':id/keys/:keyId')
  revokeKey(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Param('keyId') keyId: string) {
    return this.projects.revokeApiKey(req.user.id, id, keyId);
  }
}
