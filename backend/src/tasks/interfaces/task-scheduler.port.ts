import { Task } from '../entities/task.entity';

export const TASK_SCHEDULER_PORT = Symbol('TASK_SCHEDULER_PORT');

export interface TaskSchedulerPort {
  syncTask(task: Task): Promise<void>;
  removeTask(taskId: string): Promise<void>;
  triggerManualRun(task: Task): Promise<void>;
}
