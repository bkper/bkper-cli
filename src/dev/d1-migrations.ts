import type { Migration } from '../commands/apps/migrations.js';

const MIGRATIONS_TABLE = '"d1_migrations"';

// Same table and statements as Wrangler, so `wrangler d1 migrations` and Bkper agree on what was applied.
const CREATE_MIGRATIONS_TABLE = `CREATE TABLE IF NOT EXISTS ${MIGRATIONS_TABLE}(
		id         INTEGER PRIMARY KEY AUTOINCREMENT,
		name       TEXT UNIQUE,
		applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
);`;

const LIST_APPLIED_MIGRATIONS = `SELECT *
		FROM ${MIGRATIONS_TABLE}
		ORDER BY id`;

function buildMigrationQuery(migration: Migration): string {
    return `${migration.sql}
INSERT INTO ${MIGRATIONS_TABLE} (name)
values ('${migration.name.replace(/'/g, "''")}');`;
}

export interface D1MigrationTarget {
    prepare(query: string): {
        run(): Promise<unknown>;
        all<T>(): Promise<{ results: T[] }>;
    };
}

export class D1MigrationError extends Error {
    constructor(readonly migration: string, readonly appliedMigrations: string[], cause: unknown) {
        super(
            `Migration ${migration} failed: ${
                cause instanceof Error ? cause.message : String(cause)
            }`
        );
        this.name = 'D1MigrationError';
    }
}

/**
 * Applies the migrations not yet recorded in `d1_migrations`, in the given order.
 * Each migration runs as one atomic query together with its record, and the first
 * failure stops the run.
 *
 * @returns Names of the migrations applied by this call
 */
export async function applyD1Migrations(
    db: D1MigrationTarget,
    migrations: Migration[]
): Promise<string[]> {
    await db.prepare(CREATE_MIGRATIONS_TABLE).run();
    const { results } = await db.prepare(LIST_APPLIED_MIGRATIONS).all<{ name: string }>();
    const alreadyApplied = new Set(results.map(row => row.name));

    const applied: string[] = [];
    for (const migration of migrations) {
        if (alreadyApplied.has(migration.name)) {
            continue;
        }
        try {
            await db.prepare(buildMigrationQuery(migration)).run();
        } catch (err) {
            throw new D1MigrationError(migration.name, [...applied], err);
        }
        applied.push(migration.name);
    }
    return applied;
}
