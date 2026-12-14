import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@facility360/permissions";
import {
  BookAmenityInput,
  bookAmenitySchema,
  CreateAmenityInput,
  createAmenitySchema,
  paymentReferenceSchema,
  PaymentReferenceInput,
} from "@facility360/validation";
import { CurrentUser, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { ZodValidationPipe } from "../../common/zod-validation.pipe";
import { AmenitiesService } from "./amenities.service";

@ApiTags("Amenities & Reservations")
@ApiBearerAuth()
@Controller("amenities")
export class AmenitiesController {
  constructor(private readonly amenitiesService: AmenitiesService) {}

  @RequirePermissions(PERMISSIONS.AMENITY_READ)
  @Get()
  async list(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.amenitiesService.listAmenities(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.AMENITY_MANAGE)
  @Post()
  async create(
    @Body(new ZodValidationPipe(createAmenitySchema)) body: CreateAmenityInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.amenitiesService.createAmenity(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.AMENITY_READ)
  @Get("bookings")
  async listBookings(
    @CurrentUser() user: ServerAuthContext,
    @Query("amenityId") amenityId?: string
  ) {
    const data = await this.amenitiesService.listBookings(user, amenityId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.AMENITY_BOOK)
  @Post("book")
  async book(
    @Body(new ZodValidationPipe(bookAmenitySchema)) body: BookAmenityInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.amenitiesService.bookSlot(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.AMENITY_BOOK)
  @Post("bookings/:id/payment")
  async recordBookingPayment(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(paymentReferenceSchema)) body: PaymentReferenceInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.amenitiesService.recordBookingPayment(user, id, body.reference);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.AMENITY_BOOK)
  @Post("bookings/:id/cancel")
  async cancelBooking(
    @Param("id", new ParseUUIDPipe()) id: string,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.amenitiesService.cancelBooking(user, id);
    return { success: true, data };
  }
}
