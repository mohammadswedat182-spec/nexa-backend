import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { CreateProjectDto, UpdateProjectDto, UpdateProjectLimitsDto } from './dto';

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
      const project = await this.prisma.project.create({ data: { ...input, ownerId }, select: { id: true, name: true, slug: true, description: true, createdAt: true, updatedAt: true } });
      await this.recordAudit(project.id, ownerId, 'project.created', 'project', project.id, { slug: project.slug });
      return project;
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
    const project = await this.prisma.project.update({ where: { id }, data: input, select: { id: true, name: true, slug: true, description: true, createdAt: true, updatedAt: true } });
    await this.recordAudit(id, ownerId, 'project.updated', 'project', id, { changedFields: Object.keys(input).join(',') });
    return project;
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
    await this.recordAudit(projectId, ownerId, 'api_key.created', 'api_key', key.id, { name: key.name, prefix: key.prefix });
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
    await this.recordAudit(projectId, ownerId, 'api_key.revoked', 'api_key', keyId, { name: key.name, prefix: key.prefix });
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
    await this.recordAudit(projectId, actorId, 'member.added', 'member', user.id, { role: member.role });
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
    await this.recordAudit(projectId, actorId, 'member.removed', 'member', userId, { role: target.role });
    return { removed: true };
  }


  async createInvitation(actorId: string, projectId: string, email: string, role: 'ADMIN' | 'MEMBER') {
    const actor = await this.requireManager(actorId, projectId);
    if (actor.role !== 'OWNER' && role === 'ADMIN') throw new ConflictException('Only the project owner can invite an admin');
    const normalizedEmail = email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email: normalizedEmail }, select: { id: true, email: true, emailVerifiedAt: true } });
    if (user?.emailVerifiedAt && user.id === actorId) throw new ConflictException('You already have access to this project');
    const project = await this.prisma.project.findUnique({ where: { id: projectId }, select: { name: true, ownerId: true } });
    if (!project) throw new NotFoundException('Project not found');
    if (user?.id === project.ownerId) throw new ConflictException('The project owner already has full access');
    if (user) {
      const membership = await this.prisma.projectMember.findUnique({ where: { projectId_userId: { projectId, userId: user.id } } });
      if (membership) throw new ConflictException('This account is already a project member');
    }
    if (!process.env.RESEND_API_KEY || !process.env.RESEND_FROM_EMAIL || !process.env.APP_BASE_URL) {
      throw new Error('Email delivery is not configured (RESEND_API_KEY, RESEND_FROM_EMAIL, APP_BASE_URL)');
    }
    const rawToken = randomBytes(32).toString('base64url');
    const tokenHash = createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await this.prisma.projectInvitation.updateMany({
      where: { projectId, email: normalizedEmail, acceptedAt: null, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    const invitation = await this.prisma.projectInvitation.create({
      data: { projectId, email: normalizedEmail, role, tokenHash, invitedById: actorId, expiresAt },
      select: { id: true, email: true, role: true, expiresAt: true },
    });
    const configuredUrl = process.env.APP_BASE_URL!;
    const baseUrl = configuredUrl.endsWith('/') ? configuredUrl.slice(0, -1) : configuredUrl;
    const link = baseUrl + '/accept-invitation?token=' + encodeURIComponent(rawToken);
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: process.env.RESEND_FROM_EMAIL,
          to: [normalizedEmail],
          subject: 'You are invited to a Nexa project',
          html: '<p>You have been invited to collaborate on ' + this.escapeHtml(project.name) + '.</p><p><a href="' + link + '">Accept invitation</a></p><p>This link expires in 7 days. Sign in with this email address before accepting.</p>',
        }),
      });
      if (!response.ok) throw new Error('Email provider rejected the invitation');
    } catch (error) {
      await this.prisma.projectInvitation.updateMany({ where: { id: invitation.id, acceptedAt: null }, data: { revokedAt: new Date() } });
      throw error;
    }
    await this.recordAudit(projectId, actorId, 'invitation.sent', 'invitation', invitation.id, { role: invitation.role });
    return { ...invitation, sent: true };
  }

  async listInvitations(actorId: string, projectId: string) {
    await this.requireManager(actorId, projectId);
    return this.prisma.projectInvitation.findMany({
      where: { projectId, acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
      select: { id: true, email: true, role: true, expiresAt: true, createdAt: true, invitedById: true },
    });
  }

  async revokeInvitation(actorId: string, projectId: string, invitationId: string) {
    const actor = await this.requireManager(actorId, projectId);
    const invitation = await this.prisma.projectInvitation.findFirst({
      where: { id: invitationId, projectId, acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true, role: true },
    });
    if (!invitation) throw new NotFoundException('Pending invitation not found');
    const result = await this.prisma.projectInvitation.updateMany({
      where: { id: invitationId, projectId, acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
      data: { revokedAt: new Date() },
    });
    if (result.count !== 1) throw new ConflictException('Invitation is no longer pending');
    await this.recordAudit(projectId, actorId, 'invitation.revoked', 'invitation', invitationId, { role: invitation.role });
    return { revoked: true };
  }

  async resendInvitation(actorId: string, projectId: string, invitationId: string) {
    await this.requireManager(actorId, projectId);
    const invitation = await this.prisma.projectInvitation.findFirst({
      where: { id: invitationId, projectId, acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
      select: { email: true, role: true },
    });
    if (!invitation) throw new NotFoundException('Pending invitation not found');
    return this.createInvitation(actorId, projectId, invitation.email, invitation.role);
  }

  async acceptInvitation(userId: string, token: string) {
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const invitation = await this.prisma.projectInvitation.findFirst({
      where: { tokenHash, acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true, projectId: true, email: true, role: true },
    });
    if (!invitation) throw new NotFoundException('Invitation is invalid, expired, or already used');
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true, email: true, emailVerifiedAt: true } });
    if (!user?.emailVerifiedAt || user.email.toLowerCase() !== invitation.email) {
      throw new ConflictException('Sign in with the verified email address that received this invitation');
    }
    await this.prisma.$transaction(async (tx) => {
      const consumed = await tx.projectInvitation.updateMany({
        where: { id: invitation.id, acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
        data: { acceptedAt: new Date() },
      });
      if (consumed.count !== 1) throw new ConflictException('Invitation has already been used');
      await tx.projectMember.upsert({
        where: { projectId_userId: { projectId: invitation.projectId, userId } },
        create: { projectId: invitation.projectId, userId, role: invitation.role },
        update: { role: invitation.role },
      });
    });
    await this.recordAudit(invitation.projectId, userId, 'invitation.accepted', 'invitation', invitation.id, { role: invitation.role });
    return { accepted: true, projectId: invitation.projectId, role: invitation.role };
  }


  getPlanCatalog() {
    return {
      currency: null,
      billingEnabled: false,
      plans: [
        { id: 'FREE', name: 'Free', limits: { documents: 10000, storageBytes: 1073741824, storageFiles: 1000 }, purchasable: false },
        { id: 'PRO', name: 'Pro', limits: { documents: 100000, storageBytes: 53687091200, storageFiles: 10000 }, purchasable: false },
        { id: 'BUSINESS', name: 'Business', limits: { documents: 1000000, storageBytes: 536870912000, storageFiles: 100000 }, purchasable: false },
      ],
      notice: 'Plan tiers are a catalog preview only. Paid upgrades, prices, invoices, and payment processing are not enabled.',
    };
  }

  async getProjectPlan(actorId: string, projectId: string) {
    await this.requireManager(actorId, projectId);
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true, plan: true, maxDocuments: true, maxStorageBytes: true, maxStorageFiles: true },
    });
    if (!project) throw new NotFoundException('Project not found');
    return {
      projectId: project.id,
      currentPlan: project.plan,
      limits: {
        documents: project.maxDocuments,
        storageBytes: project.maxStorageBytes,
        storageFiles: project.maxStorageFiles,
      },
      billingStatus: 'NOT_CONFIGURED',
      canUpgrade: false,
    };
  }

  async getProjectSubscription(actorId: string, projectId: string) {
    await this.requireManager(actorId, projectId);
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: {
        id: true,
        plan: true,
        subscription: {
          select: {
            id: true, plan: true, status: true, provider: true,
            currentPeriodStart: true, currentPeriodEnd: true,
            cancelAtPeriodEnd: true, canceledAt: true, endedAt: true,
            createdAt: true, updatedAt: true,
          },
        },
      },
    });
    if (!project) throw new NotFoundException('Project not found');
    return {
      projectId: project.id,
      currentPlan: project.plan,
      billingEnabled: false,
      subscription: project.subscription ?? {
        status: 'NOT_CONFIGURED', plan: project.plan, provider: null,
        currentPeriodStart: null, currentPeriodEnd: null,
        cancelAtPeriodEnd: false, canceledAt: null, endedAt: null,
      },
      canManageBilling: false,
      notice: 'Subscription lifecycle is read-only until a verified payment provider and webhook integration are configured.',
    };
  }

  async listProjectInvoices(actorId: string, projectId: string) {
    await this.requireManager(actorId, projectId);
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true, subscription: { select: { id: true } } },
    });
    if (!project) throw new NotFoundException('Project not found');
    if (!project.subscription) return { projectId, billingEnabled: false, invoices: [], notice: 'No payment provider is configured; invoices are not issued by Nexa.' };
    const invoices = await this.prisma.billingInvoice.findMany({
      where: { subscriptionId: project.subscription.id },
      orderBy: [{ issuedAt: 'desc' }, { createdAt: 'desc' }],
      take: 50,
      select: {
        id: true, invoiceNumber: true, status: true, currency: true,
        amountDue: true, amountPaid: true, periodStart: true, periodEnd: true,
        dueAt: true, paidAt: true, issuedAt: true, hostedInvoiceUrl: true,
      },
    });
    return { projectId, billingEnabled: false, invoices, notice: 'Invoice records are read-only provider-synced metadata. Nexa does not issue invoices or process payments.' };
  }

  async getUsage(actorId: string, projectId: string) {
    await this.requireManager(actorId, projectId);
    const [project, collections, members, activeApiKeys] = await Promise.all([
      this.prisma.project.findUnique({
        where: { id: projectId },
        select: {
          documentCount: true, maxDocuments: true,
          storageBytes: true, maxStorageBytes: true,
          storageFileCount: true, maxStorageFiles: true,
        },
      }),
      this.prisma.dataDocument.groupBy({ by: ['collection'], where: { projectId } }),
      this.prisma.projectMember.count({ where: { projectId } }),
      this.prisma.apiKey.count({ where: { projectId, revokedAt: null, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] } }),
    ]);
    if (!project) throw new NotFoundException('Project not found');
    return {
      projectId,
      measuredAt: new Date().toISOString(),
      database: { documents: project.documentCount, collections: collections.length, limit: project.maxDocuments },
      storage: { files: project.storageFileCount, bytes: project.storageBytes, maxFiles: project.maxStorageFiles, maxBytes: project.maxStorageBytes },
      collaboration: { members },
      apiKeys: { active: activeApiKeys },
    };
  }

  async updateLimits(actorId: string, projectId: string, input: UpdateProjectLimitsDto) {
    await this.requireOwner(actorId, projectId);
    if (Object.keys(input).length === 0) throw new ConflictException('Provide at least one project limit');
    const updated = await this.prisma.project.update({
      where: { id: projectId },
      data: input,
      select: { id: true, maxDocuments: true, maxStorageBytes: true, maxStorageFiles: true },
    });
    await this.recordAudit(projectId, actorId, 'project.limits_updated', 'project', projectId, Object.fromEntries(Object.entries(input).filter((entry) => entry[1] !== undefined)) as Record<string, number>);
    return updated;
  }

  async listAuditLogs(actorId: string, projectId: string) {
    await this.requireManager(actorId, projectId);
    return this.prisma.projectAuditLog.findMany({ where: { projectId }, orderBy: { createdAt: 'desc' }, take: 100, select: { id: true, actorId: true, action: true, targetType: true, targetId: true, metadata: true, createdAt: true } });
  }

  private recordAudit(projectId: string, actorId: string, action: string, targetType: string, targetId: string | null, metadata?: Record<string, string | number | boolean | null>) {
    return this.prisma.projectAuditLog.create({ data: { projectId, actorId, action, targetType, targetId, ...(metadata ? { metadata } : {}) } });
  }

  private escapeHtml(value: string) {
    return value.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!);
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
