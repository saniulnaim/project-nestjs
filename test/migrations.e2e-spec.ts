import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { DataSource, type MigrationInterface } from 'typeorm';
import { entities } from '../src/database/database.config.js';

const migrationsDir = join(import.meta.dirname, '../src/database/migrations');

/** Every migration class exported from src/database/migrations/*.ts. */
async function loadMigrations() {
  const files = readdirSync(migrationsDir).filter((f) => f.endsWith('.ts'));
  const modules = await Promise.all(
    files.map((f) => import(pathToFileURL(join(migrationsDir, f)).href)),
  );
  return modules.flatMap(
    (m) => Object.values(m) as (new () => MigrationInterface)[],
  );
}

describe('Migrations', () => {
  let dataSource: DataSource;

  beforeEach(async () => {
    dataSource = new DataSource({
      type: 'better-sqlite3',
      database: ':memory:',
      entities,
      migrations: await loadMigrations(),
      synchronize: false,
    });
    await dataSource.initialize();
  });

  afterEach(async () => {
    await dataSource.destroy();
  });

  const tables = async (): Promise<string[]> =>
    (
      await dataSource.query(
        `SELECT name FROM sqlite_master WHERE type = 'table'
         AND name NOT LIKE 'sqlite_%' AND name != 'migrations' ORDER BY name`,
      )
    ).map((r: { name: string }) => r.name);

  it('build the same schema as the entities (no migration is missing)', async () => {
    await dataSource.runMigrations();

    const pending = await dataSource.driver.createSchemaBuilder().log();
    expect(pending.upQueries.map((q) => q.query)).toEqual([]);
  });

  it('create every table', async () => {
    await dataSource.runMigrations();
    expect(await tables()).toEqual([
      'cart_items',
      'carts',
      'categories',
      'order_items',
      'orders',
      'products',
      'reviews',
      'users',
    ]);
  });

  it('can be reverted and run again', async () => {
    await dataSource.runMigrations();

    while ((await dataSource.showMigrations()) === false) {
      await dataSource.undoLastMigration();
    }
    expect(await tables()).toEqual([]);

    await dataSource.runMigrations();
    expect(await tables()).toHaveLength(8);
  });
});
