import { expect } from '../helpers/test-setup.js';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { Miniflare } from 'miniflare';
import {
    applyD1Migrations,
    D1MigrationError,
    type D1MigrationTarget,
} from '../../../src/dev/d1-migrations.js';

const WRANGLER_CREATE_MIGRATIONS_TABLE = `CREATE TABLE IF NOT EXISTS "d1_migrations"(
		id         INTEGER PRIMARY KEY AUTOINCREMENT,
		name       TEXT UNIQUE,
		applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
);`;

interface NameRow {
    name: string;
}

describe('D1 migrations', function () {
    this.timeout(30000);

    let persistDir: string;
    let mf: Miniflare;
    let db: D1MigrationTarget;

    beforeEach(async function () {
        persistDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bkper-d1-'));
        mf = new Miniflare({
            modules: true,
            script: '',
            d1Databases: { DB: 'db-local' },
            d1Persist: persistDir,
        });
        db = await mf.getD1Database('DB');
    });

    afterEach(async function () {
        await mf.dispose();
        fs.rmSync(persistDir, { recursive: true, force: true });
    });

    async function names(sql: string): Promise<string[]> {
        const { results } = await db.prepare(sql).all<NameRow>();
        return results.map(row => row.name);
    }

    it('applies pending migrations once, in order', async function () {
        const migrations = [
            {
                name: '0001_init.sql',
                sql: 'CREATE TABLE notes (id INTEGER PRIMARY KEY, body TEXT);',
            },
            {
                name: '0002_seed.sql',
                sql: "-- seed\nINSERT INTO notes (body) VALUES ('a;b');\nINSERT INTO notes (body) VALUES ('c');",
            },
        ];

        const first = await applyD1Migrations(db, migrations);
        const second = await applyD1Migrations(db, migrations);

        expect(first).to.deep.equal(['0001_init.sql', '0002_seed.sql']);
        expect(second).to.deep.equal([]);
        expect(await names('SELECT name FROM d1_migrations ORDER BY id')).to.deep.equal([
            '0001_init.sql',
            '0002_seed.sql',
        ]);
        expect(await names('SELECT body AS name FROM notes ORDER BY id')).to.deep.equal([
            'a;b',
            'c',
        ]);
    });

    it('stops at the first failing migration and names it', async function () {
        const migrations = [
            { name: '0001_init.sql', sql: 'CREATE TABLE notes (id INTEGER PRIMARY KEY);' },
            {
                name: '0002_broken.sql',
                sql: 'CREATE TABLE extra (id INTEGER);\nINSERT INTO missing VALUES (1);',
            },
            { name: '0003_later.sql', sql: 'CREATE TABLE later (id INTEGER);' },
        ];

        let error: unknown;
        try {
            await applyD1Migrations(db, migrations);
        } catch (err) {
            error = err;
        }

        expect(error).to.be.instanceOf(D1MigrationError);
        const migrationError = error as D1MigrationError;
        expect(migrationError.migration).to.equal('0002_broken.sql');
        expect(migrationError.appliedMigrations).to.deep.equal(['0001_init.sql']);
        expect(migrationError.message).to.include('0002_broken.sql');
        expect(migrationError.message).to.include('missing');
        expect(await names('SELECT name FROM d1_migrations ORDER BY id')).to.deep.equal([
            '0001_init.sql',
        ]);
        expect(
            await names(
                "SELECT name FROM sqlite_schema WHERE type = 'table' AND name IN ('extra', 'later')"
            )
        ).to.deep.equal([]);
    });

    it('creates the migrations table exactly like Wrangler', async function () {
        await applyD1Migrations(db, []);

        expect(
            await names(
                "SELECT sql AS name FROM sqlite_schema WHERE type = 'table' AND name = 'd1_migrations'"
            )
        ).to.deep.equal([
            WRANGLER_CREATE_MIGRATIONS_TABLE.replace('IF NOT EXISTS ', '').replace(/;$/, ''),
        ]);
    });

    it('skips migrations recorded by Wrangler', async function () {
        await db.prepare(WRANGLER_CREATE_MIGRATIONS_TABLE).run();
        await db.prepare('CREATE TABLE notes (id INTEGER PRIMARY KEY)').run();
        await db.prepare("INSERT INTO d1_migrations (name) VALUES ('0001_init.sql')").run();

        const applied = await applyD1Migrations(db, [
            { name: '0001_init.sql', sql: 'CREATE TABLE notes (id INTEGER PRIMARY KEY);' },
            { name: '0002_more.sql', sql: 'ALTER TABLE notes ADD COLUMN body TEXT;' },
        ]);

        expect(applied).to.deep.equal(['0002_more.sql']);
    });
});
