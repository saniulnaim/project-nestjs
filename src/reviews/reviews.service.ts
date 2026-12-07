import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Product } from '../products/entities/product.entity.js';
import type { CreateReviewDto } from './dto/review.dto.js';
import { Review } from './entities/review.entity.js';

@Injectable()
export class ReviewsService {
  constructor(
    @InjectRepository(Review) private readonly reviews: Repository<Review>,
    @InjectRepository(Product) private readonly products: Repository<Product>,
  ) {}

  private async assertProductExists(id: number): Promise<void> {
    if (!(await this.products.existsBy({ id }))) {
      throw new NotFoundException('Product not found');
    }
  }

  async create(userId: number, productId: number, dto: CreateReviewDto) {
    await this.assertProductExists(productId);

    // one review per user and product (unique constraint on userId + productId)
    if (await this.reviews.existsBy({ userId, productId })) {
      throw new ConflictException('You have already reviewed this product');
    }

    const review = await this.reviews.save(
      this.reviews.create({ userId, productId, ...dto }),
    );

    return {
      id: review.id,
      productId: review.productId,
      rating: review.rating,
      comment: review.comment,
      createdAt: review.createdAt,
    };
  }
}
