import { DataSource } from 'typeorm';
import { entities } from './database.config.js';

const url = process.env.DATABASE_URL ?? 'file:./dev.db';

export default new DataSource({ // configure database connection and metadata configuration for TypeORM
  type: 'better-sqlite3',
  database: url.replace(/^file:/, ''),
  entities,
  migrations: ['dist/database/migrations/*.js'],
  synchronize: false, // to stop auto synchronization of the database schema, we will use migrations instead
});
