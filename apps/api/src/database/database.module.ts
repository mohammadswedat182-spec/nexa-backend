import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DatabaseController } from './database.controller';
import { DatabaseService } from './database.service';
import { RealtimeModule } from '../realtime/realtime.module';

@Module({
  imports: [AuthModule, RealtimeModule],
  controllers: [DatabaseController],
  providers: [DatabaseService],
})
export class DatabaseModule {}
