import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Product } from '../products/entities/product.entity.js';
import { pageMeta, paginate } from '../common/pagination.js';
import type { CreateReviewDto, ListReviewsQuery } from './dto/review.dto.js';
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

  async list(productId: number, query: ListReviewsQuery) {
    await this.assertProductExists(productId);

    const { skip, take } = paginate(query.page, query.limit);
    const [rows, total] = await this.reviews.findAndCount({
      where: { productId },
      relations: { user: true },
      order: { createdAt: 'DESC', id: 'DESC' },
      skip,
      take,
    });

    return {
      data: rows.map((r) => ({
        id: r.id,
        rating: r.rating,
        comment: r.comment,
        createdAt: r.createdAt,
        reviewer: r.user?.name ?? 'Unknown',
      })),
      meta: pageMeta(query.page, query.limit, total),
    };
  }
}
