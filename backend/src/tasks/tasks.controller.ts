import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CreateTaskDto } from './dto/create-task.dto';
import { QueryTasksDto } from './dto/query-tasks.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { PaginatedTasksResponse, TaskResponse, TasksService } from './tasks.service';

@Controller('tasks')
export class TasksController {
  constructor(private readonly tasksService: TasksService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateTaskDto): Promise<TaskResponse> {
    return this.tasksService.create(dto);
  }

  @Get()
  findAll(@Query() query: QueryTasksDto): Promise<PaginatedTasksResponse> {
    return this.tasksService.findAll(query);
  }

  @Get(':id')
  findOne(@Param('id', new ParseUUIDPipe()) id: string): Promise<TaskResponse> {
    return this.tasksService.findOne(id);
  }

  @Patch(':id')
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateTaskDto,
  ): Promise<TaskResponse> {
    return this.tasksService.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', new ParseUUIDPipe()) id: string): Promise<void> {
    return this.tasksService.remove(id);
  }

  @Post(':id/pause')
  @HttpCode(HttpStatus.OK)
  pause(@Param('id', new ParseUUIDPipe()) id: string): Promise<TaskResponse> {
    return this.tasksService.pause(id);
  }

  @Post(':id/resume')
  @HttpCode(HttpStatus.OK)
  resume(@Param('id', new ParseUUIDPipe()) id: string): Promise<TaskResponse> {
    return this.tasksService.resume(id);
  }

  @Post(':id/run')
  @HttpCode(HttpStatus.ACCEPTED)
  triggerRun(@Param('id', new ParseUUIDPipe()) id: string): Promise<{ message: string; taskId: string }> {
    return this.tasksService.triggerRun(id);
  }
}
