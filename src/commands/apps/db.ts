import * as readline from 'readline';
import fs from 'fs';
import type { Command } from 'commander';
import { getErrorMessage } from '../../auth/auth-errors.js';
import { getStoredOAuthToken } from '../../auth/local-auth-service.js';
import { readStdin } from '../../input/index.js';
import { createPlatformClient } from '../../platform/client.js';
import { databaseRestoreCommand, loadAppConfig } from './config.js';
import type {
    DatabaseExportResult,
    DatabaseQueryResult,
    DatabaseRestoreBody,
    DatabaseRestoreResult,
    DbExecuteOptions,
    DbExportOptions,
    DbOptions,
    DbRestoreOptions,
    Environment,
} from './types.js';

interface DatabaseRequest {
    params: { path: { appId: string }; query: { env: Environment } };
}

interface PlatformResult<T> {
    data?: T;
    error?: unknown;
}

interface DbPlatformClient {
    POST(
        path: '/api/apps/{appId}/db/query',
        init: DatabaseRequest & { body: { sql: string } }
    ): Promise<PlatformResult<DatabaseQueryResult>>;
    POST(
        path: '/api/apps/{appId}/db/export',
        init: DatabaseRequest
    ): Promise<PlatformResult<DatabaseExportResult>>;
    POST(
        path: '/api/apps/{appId}/db/restore',
        init: DatabaseRequest & { body: DatabaseRestoreBody }
    ): Promise<PlatformResult<DatabaseRestoreResult>>;
}

export interface DbDependencies {
    loadAppConfig: typeof loadAppConfig;
    getStoredOAuthToken: typeof getStoredOAuthToken;
    createPlatformClient(token?: string): DbPlatformClient;
    readStdin: typeof readStdin;
    fetch(url: string): Promise<Response>;
    writeFile(path: string, data: Uint8Array): Promise<void>;
    isInteractive(): boolean;
    confirm(question: string): Promise<boolean>;
    now(): Date;
}

function confirm(question: string): Promise<boolean> {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    return new Promise(resolve => {
        rl.question(question, answer => {
            rl.close();
            resolve(/^y(es)?$/i.test(answer.trim()));
        });
    });
}

const defaultDependencies: DbDependencies = {
    loadAppConfig,
    getStoredOAuthToken,
    createPlatformClient,
    readStdin,
    fetch: url => fetch(url),
    writeFile: (path, data) => fs.promises.writeFile(path, data),
    isInteractive: () => process.stdin.isTTY === true,
    confirm,
    now: () => new Date(),
};

function environment(options: DbOptions): Environment {
    return options.production ? 'production' : 'preview';
}

function resolveAppId(dependencies: DbDependencies): string {
    let config: bkper.App;
    try {
        config = dependencies.loadAppConfig();
    } catch {
        throw new Error('bkper.yaml or bkper.json not found');
    }
    if (!config?.id) {
        throw new Error('App config is missing "id" field');
    }
    return config.id;
}

function errorCode(error: unknown): string | undefined {
    if (typeof error !== 'object' || error === null || !('error' in error)) {
        return undefined;
    }
    const inner = error.error;
    if (typeof inner !== 'object' || inner === null || !('code' in inner)) {
        return undefined;
    }
    return typeof inner.code === 'string' ? inner.code : undefined;
}

function databaseError(error: unknown, env: Environment): Error {
    const message = getErrorMessage(error);
    const code = errorCode(error);
    let hint: string | undefined;
    if (code === 'READ_ONLY') {
        hint = 'Production only runs reads; run writes on preview, without --production.';
    } else if (code === 'DATABASE_NOT_FOUND' && env === 'preview') {
        hint = 'Database commands use preview by default; add --production for the production database.';
    }
    return new Error(hint ? `${message}\n  ${hint}` : message);
}

async function requestDatabase<T>(
    request: (client: DbPlatformClient) => Promise<PlatformResult<T>>,
    env: Environment,
    dependencies: DbDependencies
): Promise<T> {
    const token = await dependencies.getStoredOAuthToken();
    const { data, error } = await request(dependencies.createPlatformClient(token));
    if (error) {
        throw databaseError(error, env);
    }
    if (!data) {
        throw new Error('Unexpected empty response');
    }
    return data;
}

/**
 * Whether the global `--json` or `--format json` flag asks for JSON output.
 */
export function wantsJsonOutput(command: Pick<Command, 'optsWithGlobals'>): boolean {
    const options = command.optsWithGlobals() as { format?: string; json?: boolean };
    return options.json === true || options.format === 'json';
}

function formatCell(value: unknown): string {
    if (value === null || value === undefined) return 'NULL';
    if (typeof value === 'string') return value;
    if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
        return String(value);
    }
    return JSON.stringify(value);
}

/**
 * Renders query rows as an aligned table, or the whole result as JSON.
 */
export function renderQueryResult(result: DatabaseQueryResult, json: boolean): string {
    if (json) {
        return JSON.stringify(result, null, 2);
    }

    const rows = result.results;
    if (rows.length === 0) {
        const changes = result.meta?.changes;
        return typeof changes === 'number' && changes > 0
            ? `No rows returned. ${changes} ${changes === 1 ? 'row' : 'rows'} changed.`
            : 'No rows returned.';
    }

    const columns = [...new Set(rows.flatMap(row => Object.keys(row)))];
    const cells = rows.map(row => columns.map(column => formatCell(row[column])));
    const widths = columns.map((column, index) =>
        Math.max(column.length, ...cells.map(row => row[index].length))
    );
    const line = (values: string[]) =>
        values
            .map((value, index) => value.padEnd(widths[index]))
            .join('  ')
            .trimEnd();

    return [
        line(columns),
        line(widths.map(width => '-'.repeat(width))),
        ...cells.map(line),
        `(${rows.length} ${rows.length === 1 ? 'row' : 'rows'})`,
    ].join('\n');
}

/**
 * Runs SQL, given or read from stdin, on the app database and prints the result.
 */
export async function executeAppDatabaseSql(
    sql: string | undefined,
    options: DbExecuteOptions = {},
    dependencies: DbDependencies = defaultDependencies
): Promise<void> {
    const statement = (sql ?? (await dependencies.readStdin()) ?? '').trim();
    if (!statement) {
        throw new Error('Provide the SQL as an argument or on stdin');
    }
    const env = environment(options);
    const appId = resolveAppId(dependencies);

    const result = await requestDatabase(
        client =>
            client.POST('/api/apps/{appId}/db/query', {
                params: { path: { appId }, query: { env } },
                body: { sql: statement },
            }),
        env,
        dependencies
    );

    console.log(renderQueryResult(result, options.json === true));
}

function timestamp(date: Date): string {
    return date.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
}

/**
 * Downloads a SQL dump of the app database to a file and prints its path.
 */
export async function exportAppDatabase(
    options: DbExportOptions = {},
    dependencies: DbDependencies = defaultDependencies
): Promise<void> {
    const env = environment(options);
    const appId = resolveAppId(dependencies);
    const outputPath = options.output ?? `${appId}-${env}-${timestamp(dependencies.now())}.sql`;

    console.error(`Exporting the ${env} database of '${appId}'...`);
    const { url } = await requestDatabase(
        client =>
            client.POST('/api/apps/{appId}/db/export', {
                params: { path: { appId }, query: { env } },
            }),
        env,
        dependencies
    );

    const response = await dependencies.fetch(url);
    if (!response.ok) {
        throw new Error(`Could not download the export: HTTP ${response.status}`);
    }
    await dependencies.writeFile(outputPath, new Uint8Array(await response.arrayBuffer()));

    console.log(`Exported the ${env} database of '${appId}' to ${outputPath}`);
}

function restoreTarget(options: DbRestoreOptions): DatabaseRestoreBody {
    if (options.to && !options.bookmark) {
        return { timestamp: options.to };
    }
    if (options.bookmark && !options.to) {
        return { bookmark: options.bookmark };
    }
    throw new Error('Use exactly one of --to <timestamp> or --bookmark <bookmark>');
}

/**
 * Restores the app database in place to a timestamp or bookmark, after confirmation, and prints
 * the command that undoes it.
 */
export async function restoreAppDatabase(
    options: DbRestoreOptions = {},
    dependencies: DbDependencies = defaultDependencies
): Promise<void> {
    const target = restoreTarget(options);
    const env = environment(options);
    const appId = resolveAppId(dependencies);

    if (!options.force) {
        if (!dependencies.isInteractive()) {
            throw new Error(
                'Restoring overwrites the database in place. Run it interactively to confirm, or pass --force.'
            );
        }
        const point = 'timestamp' in target ? target.timestamp : `bookmark ${target.bookmark}`;
        const confirmed = await dependencies.confirm(
            `Restore the ${env} database of '${appId}' to ${point}? This overwrites it in place. [y/N] `
        );
        if (!confirmed) {
            console.log('Restore cancelled.');
            return;
        }
    }

    const result = await requestDatabase(
        client =>
            client.POST('/api/apps/{appId}/db/restore', {
                params: { path: { appId }, query: { env } },
                body: target,
            }),
        env,
        dependencies
    );

    console.log(`Restored the ${env} database of '${appId}' to bookmark ${result.restoredTo}`);
    console.log(`To undo: ${databaseRestoreCommand(result.undoBookmark, env)}`);
}
