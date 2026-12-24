import { ConflictException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import * as bcrypt from 'bcryptjs';

const ACCESS_TTL_SECONDS = 15 * 60;
const REFRESH_TTL_SECONDS = 30 * 24 * 60 * 60;

type RefreshPayload = { sub: string; sid: string; typ: 'refresh' };

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService, private readonly jwt: JwtService) {}

  async register(email: string, password: string) {
    const normalizedEmail = email.trim().toLowerCase();
    const passwordHash = await bcrypt.hash(password, 12);
    try {
      const user = await this.prisma.user.create({
        data: { email: normalizedEmail, passwordHash },
        select: { id: true, email: true, createdAt: true },
      });
      return this.issueSession(user.id, user);
    } catch (error) {
      if (this.isUniqueError(error)) throw new ConflictException('An account with this email already exists');
      throw error;
    }
  }

  async login(email: string, password: string) {
    const user = await this.prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
    const valid = user ? await bcrypt.compare(password, user.passwordHash) : false;
    if (!user || !valid) throw new UnauthorizedException('Invalid email or password');
    return this.issueSession(user.id, { id: user.id, email: user.email, createdAt: user.createdAt });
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
