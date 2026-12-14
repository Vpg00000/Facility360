import { BadRequestException, Controller, Get, Query } from "@nestjs/common";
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
    // Strict integer validation — Number("abc") is NaN and must never
    // reach Prisma as an Invalid Date. Default horizon is 30 days,
    // hard cap 90 to keep agenda queries bounded.
    const raw = days ?? "30";
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 1 || n > 90) {
      throw new BadRequestException("days must be an integer between 1 and 90");
    }
    const data = await this.tasksService.calendar(user, n);
    return { success: true, data };
  }
}
