import { Controller, Get, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { TasksService } from "./tasks.service";

@ApiTags("Task Centre & Calendar")
@ApiBearerAuth()
@Controller("tasks")
export class TasksController {
  constructor(private readonly tasksService: TasksService) {}

  @Get("summary")
  async summary(@CurrentUser() user: ServerAuthContext) {
    const data = await this.tasksService.summary(user);
    return { success: true, data };
  }

  @Get("calendar")
  async calendar(@CurrentUser() user: ServerAuthContext, @Query("days") days?: string) {
    const data = await this.tasksService.calendar(user, days ? Number(days) : 30);
    return { success: true, data };
  }
}
