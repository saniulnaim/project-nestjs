import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import bcrypt from 'bcryptjs';
import { DataSource, EntityManager, IsNull, Repository } from 'typeorm';
import { User } from '../users/entities/user.entity.js';
import type {
  ChangePasswordDto,
  LoginDto,
  RefreshDto,
  RegisterDto,
} from './dto/auth.dto.js';
import { RefreshToken } from './entities/refresh-token.entity.js';
import {
  TOKEN_TTL,
  expiresAt,
  generateToken,
  hashToken,
  isExpired,
} from './tokens.js';

const toPublicUser = (user: User) => ({
  id: user.id,
  email: user.email,
  name: user.name,
  role: user.role,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(RefreshToken)
    private readonly refreshTokens: Repository<RefreshToken>,
    private readonly dataSource: DataSource,
    private readonly jwt: JwtService,
  ) {}

  async register(dto: RegisterDto) {
    if (await this.users.existsBy({ email: dto.email })) {
      throw new ConflictException('Email already registered');
    }

    const user = await this.users
      .save(
        this.users.create({
          email: dto.email,
          name: dto.name,
          passwordHash: await bcrypt.hash(dto.password, 10),
        }),
      )
      .catch((error: { code?: string }) => {
        // two simultaneous sign-ups can both pass the check above
        if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
          throw new ConflictException('Email already registered');
        }
        throw error;
      });

    return this.session(user);
  }

  async login(dto: LoginDto) {
    const user = await this.users.findOneBy({ email: dto.email });
    // a Google-only account has no password, so password login never works for it
    const valid =
      user?.passwordHash != null &&
      (await bcrypt.compare(dto.password, user.passwordHash));

    if (!user || !valid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    return this.session(user);
  }

  async getProfile(id: number) {
    const user = await this.users.findOneBy({ id });

    if (!user) {
      // the token is valid but the account no longer exists
      throw new UnauthorizedException('Unauthorized');
    }

    return toPublicUser(user);
  }

  async refresh(dto: RefreshDto) {
    const invalid = () => new UnauthorizedException('Invalid refresh token');

    const stored = await this.refreshTokens.findOne({
      where: { tokenHash: hashToken(dto.refreshToken) },
      relations: { user: true },
    });

    if (!stored?.user) {
      throw invalid();
    }

    if (stored.revokedAt) {
      await this.refreshTokens.update(
        { userId: stored.userId, revokedAt: IsNull() },
        { revokedAt: new Date() },
      );
      throw invalid();
    }

    if (isExpired(stored.expiresAt)) {
      throw new UnauthorizedException('Refresh token expired');
    }

    const refreshToken = await this.dataSource.transaction(async (manager) => {
      // only one request can flip revokedAt from null; a parallel one gets 0 rows
      const result = await manager.update(
        RefreshToken,
        { id: stored.id, revokedAt: IsNull() },
        { revokedAt: new Date() },
      );

      if (!result.affected) {
        throw invalid();
      }

      return this.issueRefreshToken(stored.userId, manager);
    });

    return {
      user: toPublicUser(stored.user),
      token: await this.signAccessToken(stored.user),
      refreshToken,
    };
  }

  async logout(dto: RefreshDto): Promise<void> {
    await this.refreshTokens.delete({ tokenHash: hashToken(dto.refreshToken) });
  }

  /** Ends every session of the user (all devices). */
  async logoutAll(userId: number): Promise<void> {
    await this.refreshTokens.delete({ userId });
  }

  async changePassword(userId: number, dto: ChangePasswordDto): Promise<void> {
    const user = await this.users.findOneBy({ id: userId });

    if (!user) {
      throw new UnauthorizedException('Unauthorized');
    }

    const valid =
      user.passwordHash !== null &&
      (await bcrypt.compare(dto.currentPassword, user.passwordHash));

    // 400, not 401: a 401 would make clients think their access token expired.
    // An object body, because the global filter treats BadRequestException('text')
    // as a malformed-JSON error.
    if (!valid) {
      throw new BadRequestException({ message: 'Current password is incorrect' });
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, 10);

    await this.dataSource.transaction(async (manager) => {
      await manager.update(User, { id: userId }, { passwordHash });
      await manager.delete(RefreshToken, { userId });
    });
  }

  /** Stores a new refresh token (hash only) and returns the plain token once. */
  private async issueRefreshToken(
    userId: number,
    manager: EntityManager = this.dataSource.manager,
  ): Promise<string> {
    const { token, hash } = generateToken();

    await manager.insert(RefreshToken, {
      userId,
      tokenHash: hash,
      expiresAt: expiresAt(TOKEN_TTL.refresh),
    });

    return token;
  }

  private signAccessToken(user: User) {
    return this.jwt.signAsync({ role: user.role }, { subject: String(user.id) });
  }

  /** Access token + refresh token for a user. */
  private async session(user: User) {
    return {
      user: toPublicUser(user),
      token: await this.signAccessToken(user),
      refreshToken: await this.issueRefreshToken(user.id),
    };
  }
}
