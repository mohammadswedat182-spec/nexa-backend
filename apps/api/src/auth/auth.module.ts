import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import { ProjectAccessGuard } from './project-access.guard';

@Module({
  imports: [JwtModule.register({})],
  controllers: [AuthController],
  providers: [AuthService, JwtAuthGuard, ProjectAccessGuard],
  exports: [AuthService, JwtModule, JwtAuthGuard, ProjectAccessGuard],
})
export class AuthModule {}
