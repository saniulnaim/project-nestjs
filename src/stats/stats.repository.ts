import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

export interface SalesRow {
  date: string;
  orders: number;
  revenueCents: number;
}

export interface TopProductRow {
  productId: number;
  name: string;
  slug: string;
  unitsSold: number;
  revenueCents: number;
}


@Injectable()
export class StatsRepository {
  constructor(private readonly dataSource: DataSource) {}

  /** Orders and revenue per day, cancelled orders excluded. */
  salesByDay(from: string, to: string): Promise<SalesRow[]> {
    return this.dataSource.query(
      `SELECT
         date(createdAt)  AS date,
         COUNT(*)         AS orders,
         SUM(totalCents)  AS revenueCents
       FROM orders
       WHERE status != 'CANCELLED'
         AND date(createdAt) BETWEEN ? AND ?
       GROUP BY date(createdAt)
       ORDER BY date ASC`,
      [from, to],
    );
  }

  /** Best sellers by units sold, cancelled orders excluded. */
  topProducts(
    from: string | null,
    to: string | null,
    limit: number,
  ): Promise<TopProductRow[]> {
    return this.dataSource.query(
      `SELECT
         p.id                                  AS productId,
         p.name                                AS name,
         p.slug                                AS slug,
         SUM(oi.quantity)                      AS unitsSold,
         SUM(oi.quantity * oi.unitPriceCents)  AS revenueCents
       FROM order_items oi
       JOIN orders o   ON o.id = oi.orderId
       JOIN products p ON p.id = oi.productId
       WHERE o.status != 'CANCELLED'
         AND (? IS NULL OR date(o.createdAt) >= ?)
         AND (? IS NULL OR date(o.createdAt) <= ?)
       GROUP BY p.id
       ORDER BY unitsSold DESC, p.id ASC
       LIMIT ?`,
      [from, from, to, to, limit],
    );
  }
}
