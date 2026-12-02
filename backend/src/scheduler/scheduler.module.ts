import { BullModule } from '@nestjs/bullmq';
import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DiscordModule } from '../discord/discord.module';
import { LogsModule } from '../logs/logs.module';
import { Task } from '../tasks/entities/task.entity';
import { TASK_SCHEDULER_PORT } from '../tasks/interfaces/task-scheduler.port';
import { TASK_EXECUTION_QUEUE } from './scheduler.constants';
import { SchedulerService } from './scheduler.service';
import { TaskExecutionProcessor } from './task-execution.processor';
import { TaskLockService } from './task-lock.service';

@Global()
@Module({
  imports: [
    BullModule.registerQueue({
      name: TASK_EXECUTION_QUEUE,
    }),
    TypeOrmModule.forFeature([Task]),
    DiscordModule,
    LogsModule,
  ],
  providers: [
    TaskLockService,
    SchedulerService,
    TaskExecutionProcessor,
    {
      provide: TASK_SCHEDULER_PORT,
      useExisting: SchedulerService,
    },
  ],
  exports: [SchedulerService, TASK_SCHEDULER_PORT],
})
export class SchedulerModule {}
