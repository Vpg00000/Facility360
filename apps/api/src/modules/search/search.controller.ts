import { Controller, Get, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { SearchService } from "./search.service";

@ApiTags("Global Search")
@ApiBearerAuth()
@Controller("search")
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  @Get()
  async search(
    @CurrentUser() user: ServerAuthContext,
    @Query("q") q?: string
  ) {
    const data = await this.searchService.search(user, q ?? "");
    return { success: true, data };
  }

  @Get("recent")
  async recent(@CurrentUser() user: ServerAuthContext) {
    const data = await this.searchService.getRecentSearches(user);
    return { success: true, data };
  }

  @Get("suggestions")
  async suggestions(
    @CurrentUser() user: ServerAuthContext,
    @Query("q") q?: string
  ) {
    const data = await this.searchService.getSuggestions(user, q ?? "");
    return { success: true, data };
  }
}
