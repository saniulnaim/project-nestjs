import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Review } from './entities/review.entity.js';

/**
 * All database access for reviews lives here. The service decides *what*
 * should happen (rules, errors); this class knows *how* to talk to the DB.
 */
@Injectable()
export class ReviewsRepository {
  constructor(
    @InjectRepository(Review) private readonly repo: Repository<Review>,
  ) {}

  existsForUser(userId: number, productId: number): Promise<boolean> {
    return this.repo.existsBy({ userId, productId });
  }

  create(data: Pick<Review, 'userId' | 'productId' | 'rating' | 'comment'>) {
    return this.repo.save(this.repo.create(data));
  }

  /** One page of a product's reviews, newest first, with the reviewer loaded. */
  findPageByProduct(
    productId: number,
    skip: number,
    take: number,
  ): Promise<[Review[], number]> {
    return this.repo.findAndCount({
      where: { productId },
      relations: { user: true },
      order: { createdAt: 'DESC', id: 'DESC' }, // id keeps pages stable
      skip,
      take,
    });
  }
}
