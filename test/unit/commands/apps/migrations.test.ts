import { expect } from '../../helpers/test-setup.js';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { isMigrationFileName, readMigrations } from '../../../../src/commands/apps/migrations.js';

describe('app migrations', function () {
    let projectRoot: string;

    beforeEach(function () {
        projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'bkper-migrations-'));
    });

    afterEach(function () {
        fs.rmSync(projectRoot, { recursive: true, force: true });
    });

    describe('readMigrations', function () {
        it('returns no migrations when the migrations folder is missing', function () {
            expect(readMigrations(projectRoot)).to.deep.equal([]);
        });

        it('reads top-level .sql files in name order', function () {
            const dir = path.join(projectRoot, 'migrations');
            fs.mkdirSync(path.join(dir, 'nested'), { recursive: true });
            fs.writeFileSync(path.join(dir, '0002_more.sql'), 'CREATE TABLE b (id INTEGER);');
            fs.writeFileSync(path.join(dir, '0001_init.sql'), 'CREATE TABLE a (id INTEGER);');
            fs.writeFileSync(path.join(dir, 'README.md'), '# notes');
            fs.writeFileSync(path.join(dir, '.hidden.sql'), 'SELECT 1;');
            fs.writeFileSync(path.join(dir, 'nested', '0003_nested.sql'), 'SELECT 1;');

            expect(readMigrations(projectRoot)).to.deep.equal([
                { name: '0001_init.sql', sql: 'CREATE TABLE a (id INTEGER);' },
                { name: '0002_more.sql', sql: 'CREATE TABLE b (id INTEGER);' },
            ]);
        });
    });

    describe('isMigrationFileName', function () {
        it('accepts plain .sql file names', function () {
            expect(isMigrationFileName('0001_init.sql')).to.be.true;
            expect(isMigrationFileName("0002_o'brien.sql")).to.be.true;
        });

        it('rejects paths, hidden files and other extensions', function () {
            expect(isMigrationFileName('nested/0001.sql')).to.be.false;
            expect(isMigrationFileName('..\\0001.sql')).to.be.false;
            expect(isMigrationFileName('.hidden.sql')).to.be.false;
            expect(isMigrationFileName('.sql')).to.be.false;
            expect(isMigrationFileName('0001_init.txt')).to.be.false;
            expect(isMigrationFileName('')).to.be.false;
        });
    });
});
