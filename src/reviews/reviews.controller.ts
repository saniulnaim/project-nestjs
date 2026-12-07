import { Controller, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { ZodBody } from '../common/docs/zod-params.js';
import { idPipe } from '../common/pipes/id.pipe.js';
import { createReviewSchema, type CreateReviewDto } from './dto/review.dto.js';
import { ReviewsService } from './reviews.service.js';

@Controller('products/:id/reviews')
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Post()
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  create(
    @CurrentUser() user: AuthUser,
    @Param('id', idPipe('product')) productId: number,
    @ZodBody(createReviewSchema) dto: CreateReviewDto,
  ) {
    return this.reviewsService.create(user.id, productId, dto);
  }
}
