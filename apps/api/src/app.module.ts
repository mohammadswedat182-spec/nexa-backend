import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { HealthController } from './health.controller';
import { PrismaModule } from './prisma/prisma.module';
import { ProjectsModule } from './projects/projects.module';
import { DatabaseModule } from './database/database.module';

@Module({
  imports: [PrismaModule, AuthModule, ProjectsModule, DatabaseModule],
  controllers: [HealthController],
})
export class AppModule {}
