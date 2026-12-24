import { ConflictException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import * as bcrypt from 'bcryptjs';

const ACCESS_TTL_SECONDS = 15 * 60;
const REFRESH_TTL_SECONDS = 30 * 24 * 60 * 60;

type RefreshPayload = { sub: string; sid: string; typ: 'refresh' };

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService, private readonly jwt: JwtService) {}

  async register(email: string, password: string) {
    this.assertEmailConfig();
    const normalizedEmail = email.trim().toLowerCase();
    const passwordHash = await bcrypt.hash(password, 12);
    try {
      const user = await this.prisma.user.create({
        data: { email: normalizedEmail, passwordHash },
        select: { id: true, email: true, createdAt: true },
      });
      await this.createAndSendToken(user.id, user.email, 'EMAIL_VERIFICATION');
      return { verificationRequired: true, message: 'Check your email to verify your account.' };
    } catch (error) {
      if (this.isUniqueError(error)) throw new ConflictException('An account with this email already exists');
      throw error;
    }
  }

  async login(email: string, password: string) {
    const user = await this.prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
    const valid = user ? await bcrypt.compare(password, user.passwordHash) : false;
    if (!user || !valid) throw new UnauthorizedException('Invalid email or password');
    if (!user.emailVerifiedAt) throw new UnauthorizedException('Verify your email before signing in');
    return this.issueSession(user.id, { id: user.id, email: user.email, createdAt: user.createdAt });
  }


  async requestEmailVerification(email: string) {
    const user = await this.prisma.user.findUnique({ where: { email: email.trim().toLowerCase() }, select: { id: true, email: true, emailVerifiedAt: true } });
    if (user && !user.emailVerifiedAt) await this.createAndSendToken(user.id, user.email, 'EMAIL_VERIFICATION');
    return { accepted: true, message: 'If the account needs verification, an email will be sent.' };
  }

  async verifyEmail(token: string) {
    const record = await this.prisma.authToken.findFirst({ where: { tokenHash: this.hash(token), purpose: 'EMAIL_VERIFICATION', usedAt: null, expiresAt: { gt: new Date() } }, select: { id: true, userId: true } });
    if (!record) throw new UnauthorizedException('Verification link is invalid or expired');
    await this.prisma.$transaction(async (tx) => {
      const consumed = await tx.authToken.updateMany({ where: { id: record.id, usedAt: null, expiresAt: { gt: new Date() } }, data: { usedAt: new Date() } });
      if (consumed.count !== 1) throw new UnauthorizedException('Verification link is invalid or expired');
      await tx.user.update({ where: { id: record.userId }, data: { emailVerifiedAt: new Date() } });
      await tx.authToken.updateMany({ where: { userId: record.userId, purpose: 'EMAIL_VERIFICATION', usedAt: null }, data: { usedAt: new Date() } });
    });
    return { verified: true, message: 'Email verified. You can now sign in.' };
  }

  async requestPasswordReset(email: string) {
    const user = await this.prisma.user.findUnique({ where: { email: email.trim().toLowerCase() }, select: { id: true, email: true } });
    if (user) await this.createAndSendToken(user.id, user.email, 'PASSWORD_RESET');
    return { accepted: true, message: 'If the account exists, password reset instructions will be sent.' };
  }

  async resetPassword(token: string, newPassword: string) {
    const record = await this.prisma.authToken.findFirst({ where: { tokenHash: this.hash(token), purpose: 'PASSWORD_RESET', usedAt: null, expiresAt: { gt: new Date() } }, select: { id: true, userId: true } });
    if (!record) throw new UnauthorizedException('Password reset link is invalid or expired');
    const passwordHash = await bcrypt.hash(newPassword, 12);
    await this.prisma.$transaction(async (tx) => {
      const consumed = await tx.authToken.updateMany({ where: { id: record.id, usedAt: null, expiresAt: { gt: new Date() } }, data: { usedAt: new Date() } });
      if (consumed.count !== 1) throw new UnauthorizedException('Password reset link is invalid or expired');
      await tx.user.update({ where: { id: record.userId }, data: { passwordHash } });
      await tx.session.updateMany({ where: { userId: record.userId, revokedAt: null }, data: { revokedAt: new Date() } });
      await tx.authToken.updateMany({ where: { userId: record.userId, purpose: 'PASSWORD_RESET', usedAt: null }, data: { usedAt: new Date() } });
    });
    return { passwordReset: true, message: 'Password updated. Sign in again.' };
  }

  private assertEmailConfig() {
    if (!process.env.RESEND_API_KEY || !process.env.RESEND_FROM_EMAIL || !process.env.APP_BASE_URL) {
      throw new Error('Email delivery is not configured (RESEND_API_KEY, RESEND_FROM_EMAIL, APP_BASE_URL)');
    }
  }

  private async createAndSendToken(userId: string, email: string, purpose: 'EMAIL_VERIFICATION' | 'PASSWORD_RESET') {
    this.assertEmailConfig();
    const rawToken = randomBytes(32).toString('base64url');
    const tokenHash = this.hash(rawToken);
    const expiresAt = new Date(Date.now() + (purpose === 'EMAIL_VERIFICATION' ? 24 : 1) * 60 * 60 * 1000);
    await this.prisma.authToken.updateMany({ where: { userId, purpose, usedAt: null }, data: { usedAt: new Date() } });
    await this.prisma.authToken.create({ data: { userId, purpose, tokenHash, expiresAt } });
    const configuredUrl = process.env.APP_BASE_URL!;
    const baseUrl = configuredUrl.endsWith('/') ? configuredUrl.slice(0, -1) : configuredUrl;
    const route = purpose === 'EMAIL_VERIFICATION' ? 'verify-email' : 'reset-password';
    const link = baseUrl + '/' + route + '?token=' + encodeURIComponent(rawToken);
    const subject = purpose === 'EMAIL_VERIFICATION' ? 'Verify your Nexa account' : 'Reset your Nexa password';
    const html = purpose === 'EMAIL_VERIFICATION'
      ? '<p>Verify your Nexa account:</p><p><a href="' + link + '">Verify email</a></p><p>This link expires in 24 hours.</p>'
      : '<p>A password reset was requested for your Nexa account:</p><p><a href="' + link + '">Reset password</a></p><p>This link expires in 1 hour. If you did not request this, ignore this email.</p>';
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: process.env.RESEND_FROM_EMAIL, to: [email], subject, html }),
      });
      if (!response.ok) throw new Error('Email provider rejected the message');
    } catch (error) {
      await this.prisma.authToken.updateMany({ where: { tokenHash, usedAt: null }, data: { usedAt: new Date() } });
      throw error;
    }
  }

  async refresh(refreshToken: string) {
    const payload = await this.verifyRefreshToken(refreshToken);
    const session = await this.prisma.session.findFirst({
      where: { id: payload.sid, userId: payload.sub, revokedAt: null, expiresAt: { gt: new Date() } },
    });
    if (!session || !this.safeHashMatch(session.refreshTokenHash, refreshToken)) {
      throw new UnauthorizedException('Refresh token is invalid, expired, or already used');
    }

    const tokens = await this.makeTokens(payload.sub, session.id);
    const nextExpiry = new Date(Date.now() + REFRESH_TTL_SECONDS * 1000);
    const rotated = await this.prisma.session.updateMany({
      where: { id: session.id, refreshTokenHash: session.refreshTokenHash, revokedAt: null, expiresAt: { gt: new Date() } },
      data: { refreshTokenHash: this.hash(tokens.refreshToken), expiresAt: nextExpiry },
    });
    if (rotated.count !== 1) throw new UnauthorizedException('Refresh token has already been used');
    return this.tokenResponse(tokens);
  }

  async logout(refreshToken: string) {
    const payload = await this.verifyRefreshToken(refreshToken);
    const session = await this.prisma.session.findFirst({
      where: { id: payload.sid, userId: payload.sub, revokedAt: null },
    });
    if (!session || !this.safeHashMatch(session.refreshTokenHash, refreshToken)) {
      throw new UnauthorizedException('Refresh token is invalid');
    }
    await this.prisma.session.updateMany({
      where: { id: session.id, refreshTokenHash: session.refreshTokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { loggedOut: true };
  }

  async listSessions(userId: string) {
    return this.prisma.session.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: { id: true, createdAt: true, expiresAt: true, revokedAt: true },
    });
  }

  async revokeSession(userId: string, sessionId: string) {
    const result = await this.prisma.session.updateMany({
      where: { id: sessionId, userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (result.count !== 1) throw new NotFoundException('Active session not found');
    return { revoked: true };
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, createdAt: true },
    });
    if (!user) throw new UnauthorizedException('Account no longer exists');
    return user;
  }

  private async issueSession(userId: string, user: { id: string; email: string; createdAt: Date }) {
    const sessionId = randomUUID();
    const tokens = await this.makeTokens(userId, sessionId);
    await this.prisma.session.create({
      data: {
        id: sessionId,
        userId,
        refreshTokenHash: this.hash(tokens.refreshToken),
        expiresAt: new Date(Date.now() + REFRESH_TTL_SECONDS * 1000),
      },
    });
    return { user, ...this.tokenResponse(tokens) };
  }

  private async makeTokens(userId: string, sessionId: string) {
    const accessSecret = this.secret('JWT_ACCESS_SECRET');
    const refreshSecret = this.secret('JWT_REFRESH_SECRET');
    const [accessToken, refreshToken] = await Promise.all([
      this.jwt.signAsync({ sub: userId, typ: 'access' }, { secret: accessSecret, expiresIn: ACCESS_TTL_SECONDS }),
      this.jwt.signAsync({ sub: userId, sid: sessionId, typ: 'refresh' }, { secret: refreshSecret, expiresIn: REFRESH_TTL_SECONDS }),
    ]);
    return { accessToken, refreshToken };
  }

  private async verifyRefreshToken(token: string): Promise<RefreshPayload> {
    try {
      const payload = await this.jwt.verifyAsync<RefreshPayload>(token, { secret: this.secret('JWT_REFRESH_SECRET') });
      if (payload.typ !== 'refresh' || typeof payload.sub !== 'string' || typeof payload.sid !== 'string') {
        throw new Error('Invalid token claims');
      }
      return payload;
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }
  }

  private tokenResponse(tokens: { accessToken: string; refreshToken: string }) {
    return { ...tokens, tokenType: 'Bearer', expiresIn: ACCESS_TTL_SECONDS };
  }

  private secret(name: 'JWT_ACCESS_SECRET' | 'JWT_REFRESH_SECRET') {
    const value = process.env[name];
    if (!value || value.length < 32) throw new Error(`${name} must be set to at least 32 characters`);
    return value;
  }

  private hash(value: string) {
    return createHash('sha256').update(value).digest('hex');
  }

  private safeHashMatch(expectedHash: string, token: string) {
    const expected = Buffer.from(expectedHash, 'hex');
    const actual = Buffer.from(this.hash(token), 'hex');
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  }

  private isUniqueError(error: unknown) {
    return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
  }
}
