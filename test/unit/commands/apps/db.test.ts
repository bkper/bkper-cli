import { expect, setupTestEnvironment } from '../../helpers/test-setup.js';
import sinon from 'sinon';
import {
    exportAppDatabase,
    executeAppDatabaseSql,
    renderQueryResult,
    restoreAppDatabase,
    type DbDependencies,
} from '../../../../src/commands/apps/db.js';

function dependencies(overrides: Partial<DbDependencies> = {}): DbDependencies {
    return {
        loadAppConfig: () => ({ id: 'my-app' }) as bkper.App,
        getStoredOAuthToken: async () => 'token-123',
        createPlatformClient: () => ({ POST: sinon.stub().rejects(new Error('unexpected call')) }),
        readStdin: async () => null,
        fetch: sinon.stub().rejects(new Error('unexpected fetch')),
        writeFile: sinon.stub().resolves(),
        isInteractive: () => true,
        confirm: async () => true,
        now: () => new Date('2026-01-27T12:34:56.789Z'),
        ...overrides,
    };
}

function output(stub: sinon.SinonStub): string {
    return stub.args.map(args => args.join(' ')).join('\n');
}

describe('CLI - app db Commands', function () {
    let log: sinon.SinonStub;

    beforeEach(function () {
        setupTestEnvironment();
        log = sinon.stub(console, 'log');
        sinon.stub(console, 'error');
    });

    afterEach(function () {
        sinon.restore();
    });

    describe('execute', function () {
        it('should run SQL on the preview database by default', async function () {
            const post = sinon.stub().resolves({ data: { results: [{ id: 1 }] } });

            await executeAppDatabaseSql(
                'SELECT 1',
                {},
                dependencies({ createPlatformClient: () => ({ POST: post }) })
            );

            expect(post.firstCall.args).to.deep.equal([
                '/api/apps/{appId}/db/query',
                {
                    params: { path: { appId: 'my-app' }, query: { env: 'preview' } },
                    body: { sql: 'SELECT 1' },
                },
            ]);
        });

        it('should use production only with --production', async function () {
            const post = sinon.stub().resolves({ data: { results: [] } });

            await executeAppDatabaseSql(
                'SELECT 1',
                { production: true },
                dependencies({ createPlatformClient: () => ({ POST: post }) })
            );

            expect(post.firstCall.args[1].params.query).to.deep.equal({ env: 'production' });
        });

        it('should read the SQL from stdin when no argument is given', async function () {
            const post = sinon.stub().resolves({ data: { results: [] } });

            await executeAppDatabaseSql(
                undefined,
                {},
                dependencies({
                    createPlatformClient: () => ({ POST: post }),
                    readStdin: async () => 'SELECT * FROM notes',
                })
            );

            expect(post.firstCall.args[1].body).to.deep.equal({ sql: 'SELECT * FROM notes' });
        });

        it('should refuse to run without SQL', async function () {
            const post = sinon.stub();

            await expectRejection(
                executeAppDatabaseSql('  ', {}, dependencies({ createPlatformClient: () => ({ POST: post }) })),
                /SQL/
            );
            expect(post.called).to.equal(false);
        });

        it('should print rows as a table by default and as JSON with --json', async function () {
            const result = { results: [{ id: 1, title: 'Hello', done: null }], meta: { rows_read: 1 } };
            const post = sinon.stub().resolves({ data: result });
            const deps = dependencies({ createPlatformClient: () => ({ POST: post }) });

            await executeAppDatabaseSql('SELECT * FROM notes', {}, deps);
            const table = output(log);
            expect(table).to.match(/id\s+title\s+done/);
            expect(table).to.match(/1\s+Hello\s+NULL/);

            log.resetHistory();
            await executeAppDatabaseSql('SELECT * FROM notes', { json: true }, deps);
            expect(JSON.parse(output(log))).to.deep.equal(result);
        });

        it('should render explicit READ_ONLY, DATABASE_NOT_FOUND and ACCESS_DENIED errors', async function () {
            const failWith = (code: string, message: string) =>
                dependencies({
                    createPlatformClient: () => ({
                        POST: sinon.stub().resolves({ error: { success: false, error: { code, message } } }),
                    }),
                });

            await expectRejection(
                executeAppDatabaseSql(
                    'DELETE FROM notes',
                    { production: true },
                    failWith('READ_ONLY', 'The production database is read-only here.')
                ),
                /read-only[\s\S]*preview/
            );
            await expectRejection(
                executeAppDatabaseSql(
                    'SELECT 1',
                    {},
                    failWith('DATABASE_NOT_FOUND', "App 'my-app' has no database in preview.")
                ),
                /no database in preview[\s\S]*--production/
            );
            await expectRejection(
                executeAppDatabaseSql(
                    'SELECT 1',
                    {},
                    failWith('ACCESS_DENIED', "You do not have permission to use app 'my-app' database.")
                ),
                /do not have permission/
            );
        });
    });

    describe('renderQueryResult', function () {
        it('should say when no rows came back, with the changed rows count', function () {
            expect(renderQueryResult({ results: [], meta: { changes: 2 } }, false)).to.include(
                '2 rows changed'
            );
        });
    });

    describe('export', function () {
        it('should download the preview dump to a timestamped file and print its path', async function () {
            const post = sinon.stub().resolves({ data: { url: 'https://dump.example/x.sql' } });
            const fetch = sinon.stub().resolves(new Response('CREATE TABLE notes (id INTEGER);'));
            const writeFile = sinon.stub().resolves();

            await exportAppDatabase(
                {},
                dependencies({ createPlatformClient: () => ({ POST: post }), fetch, writeFile })
            );

            expect(post.firstCall.args).to.deep.equal([
                '/api/apps/{appId}/db/export',
                { params: { path: { appId: 'my-app' }, query: { env: 'preview' } } },
            ]);
            expect(fetch.firstCall.args[0]).to.equal('https://dump.example/x.sql');
            const [path, data] = writeFile.firstCall.args;
            expect(path).to.equal('my-app-preview-20260127T123456Z.sql');
            expect(Buffer.from(data).toString()).to.equal('CREATE TABLE notes (id INTEGER);');
            expect(output(log)).to.include('my-app-preview-20260127T123456Z.sql');
        });

        it('should export production to --output', async function () {
            const post = sinon.stub().resolves({ data: { url: 'https://dump.example/x.sql' } });
            const writeFile = sinon.stub().resolves();

            await exportAppDatabase(
                { production: true, output: 'backup.sql' },
                dependencies({
                    createPlatformClient: () => ({ POST: post }),
                    fetch: sinon.stub().resolves(new Response('')),
                    writeFile,
                })
            );

            expect(post.firstCall.args[1].params.query).to.deep.equal({ env: 'production' });
            expect(writeFile.firstCall.args[0]).to.equal('backup.sql');
        });

        it('should fail when the dump cannot be downloaded', async function () {
            const writeFile = sinon.stub().resolves();

            await expectRejection(
                exportAppDatabase(
                    {},
                    dependencies({
                        createPlatformClient: () => ({
                            POST: sinon.stub().resolves({ data: { url: 'https://dump.example/x.sql' } }),
                        }),
                        fetch: sinon.stub().resolves(new Response('gone', { status: 404 })),
                        writeFile,
                    })
                ),
                /404/
            );
            expect(writeFile.called).to.equal(false);
        });
    });

    describe('restore', function () {
        it('should require exactly one of --to or --bookmark', async function () {
            const post = sinon.stub();
            const deps = dependencies({ createPlatformClient: () => ({ POST: post }) });

            await expectRejection(restoreAppDatabase({ force: true }, deps), /exactly one/);
            await expectRejection(
                restoreAppDatabase({ to: '2026-01-27T12:00:00Z', bookmark: 'b-1', force: true }, deps),
                /exactly one/
            );
            expect(post.called).to.equal(false);
        });

        it('should refuse in a non-interactive session without --force', async function () {
            const post = sinon.stub();

            await expectRejection(
                restoreAppDatabase(
                    { bookmark: 'b-1' },
                    dependencies({
                        createPlatformClient: () => ({ POST: post }),
                        isInteractive: () => false,
                    })
                ),
                /--force/
            );
            expect(post.called).to.equal(false);
        });

        it('should not restore when the confirmation is declined', async function () {
            const post = sinon.stub();

            await restoreAppDatabase(
                { bookmark: 'b-1' },
                dependencies({ createPlatformClient: () => ({ POST: post }), confirm: async () => false })
            );

            expect(post.called).to.equal(false);
        });

        it('should restore preview after confirmation and print the undo command', async function () {
            const post = sinon.stub().resolves({ data: { restoredTo: 'b-now', undoBookmark: 'b-undo' } });
            const confirm = sinon.stub().resolves(true);

            await restoreAppDatabase(
                { to: '2026-01-27T12:00:00Z' },
                dependencies({ createPlatformClient: () => ({ POST: post }), confirm })
            );

            expect(confirm.calledOnce).to.equal(true);
            expect(post.firstCall.args).to.deep.equal([
                '/api/apps/{appId}/db/restore',
                {
                    params: { path: { appId: 'my-app' }, query: { env: 'preview' } },
                    body: { timestamp: '2026-01-27T12:00:00Z' },
                },
            ]);
            const printed = output(log);
            expect(printed).to.include('b-now');
            expect(printed).to.include('bkper app db restore --bookmark b-undo');
            expect(printed).to.not.include('--production');
        });

        it('should restore production with --force and undo with --production', async function () {
            const post = sinon.stub().resolves({ data: { restoredTo: 'b-now', undoBookmark: 'b-undo' } });
            const confirm = sinon.stub().resolves(false);

            await restoreAppDatabase(
                { bookmark: 'b-1', production: true, force: true },
                dependencies({
                    createPlatformClient: () => ({ POST: post }),
                    confirm,
                    isInteractive: () => false,
                })
            );

            expect(confirm.called).to.equal(false);
            expect(post.firstCall.args[1]).to.deep.equal({
                params: { path: { appId: 'my-app' }, query: { env: 'production' } },
                body: { bookmark: 'b-1' },
            });
            expect(output(log)).to.include(
                'bkper app db restore --bookmark b-undo --production'
            );
        });
    });
});

async function expectRejection(promise: Promise<unknown>, pattern: RegExp): Promise<void> {
    let failure: unknown;
    try {
        await promise;
    } catch (err) {
        failure = err;
    }
    expect(failure).to.be.instanceOf(Error);
    expect((failure as Error).message).to.match(pattern);
}
