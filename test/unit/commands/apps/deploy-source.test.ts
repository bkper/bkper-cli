import { expect, getTestPaths } from '../../helpers/test-setup.js';
import fs from 'fs';
import os from 'os';
import path from 'path';
import sinon from 'sinon';

const { __dirname } = getTestPaths(import.meta.url);

describe('CLI - apps deploy source paths', function () {
    let resolveSourceDeployPaths: typeof import('../../../../src/commands/apps/deploy.js').resolveSourceDeployPaths;
    let buildPlatformDeployMetadata: typeof import('../../../../src/commands/apps/deploy.js').buildPlatformDeployMetadata;

    before(async function () {
        const deployModule = await import('../../../../src/commands/apps/deploy.js');
        resolveSourceDeployPaths = deployModule.resolveSourceDeployPaths;
        buildPlatformDeployMetadata = deployModule.buildPlatformDeployMetadata;
    });

    it('should resolve server bundle and assets paths', function () {
        const result = resolveSourceDeployPaths({
            server: 'server/src/index.ts',
            client: 'client',
        });

        expect(result.bundlePath).to.include('dist/server/index.js');
        expect(result.bundleDir).to.include('dist/server');
        expect(result.assetsDir).to.include('dist/client');
    });

    it('should resolve server bundle path without assets', function () {
        const result = resolveSourceDeployPaths({
            server: 'server/src/index.ts',
        });

        expect(result.bundlePath).to.include('dist/server/index.js');
        expect(result.bundleDir).to.include('dist/server');
        expect(result.assetsDir).to.be.undefined;
    });

    it('should throw when server worker is missing', function () {
        expect(() =>
            resolveSourceDeployPaths({
                server: '',
            })
        ).to.throw('No server worker configured');
    });

    it('should build platform metadata with KV binding and compatibility date', function () {
        const metadata = buildPlatformDeployMetadata({
            server: 'server/src/index.ts',
            services: ['KV'],
            compatibilityDate: '2026-01-29',
        });

        expect(metadata).to.deep.equal({
            bindings: {
                kv_namespaces: [{ binding: 'KV' }],
            },
            compatibility_date: '2026-01-29',
        });
    });

    it('should include managed provenance with declared branch and full SHA', function () {
        const metadata = buildPlatformDeployMetadata(
            {server: 'server/src/index.ts'},
            {
                mode: 'managed',
                declaredBranch: 'feature/provenance',
                commitSha: '0123456789abcdef0123456789abcdef01234567',
            }
        );

        expect(metadata).to.deep.equal({
            source: {
                mode: 'managed',
                declaredBranch: 'feature/provenance',
                commitSha: '0123456789abcdef0123456789abcdef01234567',
            },
        });
    });

    it('should omit platform metadata when no deploy metadata is configured', function () {
        const metadata = buildPlatformDeployMetadata({
            server: 'server/src/index.ts',
        });

        expect(metadata).to.be.undefined;
    });

    it('should bind the DB service as a D1 database alongside KV', function () {
        const metadata = buildPlatformDeployMetadata({
            server: 'server/src/index.ts',
            services: ['KV', 'DB'],
        });

        expect(metadata).to.deep.equal({
            bindings: {
                kv_namespaces: [{ binding: 'KV' }],
                d1_databases: [{ binding: 'DB' }],
            },
        });
    });

    it('should bind the BUCKET service as an R2 bucket', function () {
        const metadata = buildPlatformDeployMetadata({
            server: 'server/src/index.ts',
            services: ['BUCKET'],
        });

        expect(metadata).to.deep.equal({
            bindings: {
                r2_buckets: [{ binding: 'BUCKET' }],
            },
        });
    });

    it('should bind the BUCKET service alongside KV and DB', function () {
        const metadata = buildPlatformDeployMetadata({
            server: 'server/src/index.ts',
            services: ['KV', 'DB', 'BUCKET'],
        });

        expect(metadata).to.deep.equal({
            bindings: {
                kv_namespaces: [{ binding: 'KV' }],
                d1_databases: [{ binding: 'DB' }],
                r2_buckets: [{ binding: 'BUCKET' }],
            },
        });
    });
});

describe('CLI - apps deploy D1 migrations', function () {
    let deployModule: typeof import('../../../../src/commands/apps/deploy.js');
    let projectRoot: string;

    before(async function () {
        deployModule = await import('../../../../src/commands/apps/deploy.js');
    });

    beforeEach(function () {
        projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'bkper-deploy-migrations-'));
    });

    afterEach(function () {
        sinon.restore();
        fs.rmSync(projectRoot, { recursive: true, force: true });
    });

    function writeMigration(name: string, sql: string): void {
        const dir = path.join(projectRoot, 'migrations');
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, name), sql);
    }

    it('should send the migrations field sorted by name when DB is declared', function () {
        writeMigration('0002_more.sql', 'CREATE TABLE b (id INTEGER);');
        writeMigration('0001_init.sql', 'CREATE TABLE a (id INTEGER);');

        const migrations = deployModule.readDeployMigrations(
            { server: 'server/src/index.ts', services: ['DB'] },
            projectRoot
        );
        const formData = deployModule.buildDeployFormData({
            bundle: Buffer.from('export default {}'),
            migrations,
        });

        expect(JSON.parse(String(formData.get('migrations')))).to.deep.equal([
            { name: '0001_init.sql', sql: 'CREATE TABLE a (id INTEGER);' },
            { name: '0002_more.sql', sql: 'CREATE TABLE b (id INTEGER);' },
        ]);
        expect(formData.get('bundle')).to.be.instanceOf(Blob);
    });

    it('should not send a migrations field when there are no migrations', function () {
        const migrations = deployModule.readDeployMigrations(
            { server: 'server/src/index.ts', services: ['DB'] },
            projectRoot
        );
        const formData = deployModule.buildDeployFormData({
            bundle: Buffer.from('export default {}'),
            migrations,
        });

        expect(formData.has('migrations')).to.be.false;
    });

    it('should refuse migrations when DB is not declared', function () {
        writeMigration('0001_init.sql', 'CREATE TABLE a (id INTEGER);');

        expect(() =>
            deployModule.readDeployMigrations(
                { server: 'server/src/index.ts', services: ['KV'] },
                projectRoot
            )
        ).to.throw(/add DB to deployment\.services/);
    });

    it('should print applied migrations and the restore point', function () {
        const log = sinon.stub(console, 'log');

        deployModule.renderDeployDatabase({
            appliedMigrations: ['0001_init.sql', '0002_more.sql'],
            restorePoint: 'bookmark-123',
        });

        const output = log.args.map(args => args.join(' ')).join('\n');
        expect(output).to.include('0001_init.sql');
        expect(output).to.include('0002_more.sql');
        expect(output).to.include('bookmark-123');
    });

    it('should print when no migrations were pending', function () {
        const log = sinon.stub(console, 'log');

        deployModule.renderDeployDatabase({ appliedMigrations: [] });

        const output = log.args.map(args => args.join(' ')).join('\n');
        expect(output).to.include('No pending migrations');
    });
});
