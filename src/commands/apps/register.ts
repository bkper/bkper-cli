import type { Command } from 'commander';
import { withAction } from '../action.js';
import { collectProperty } from '../cli-helpers.js';
import { setupBkper } from '../../bkper-factory.js';
import { readStdin } from '../../input/index.js';
import { renderList, renderItem } from '../../render/index.js';
import { isInteractiveOutput } from '../../render/output.js';
import { validateRequiredOptions, throwIfErrors } from '../../utils/validation.js';
import {
    getAppFormatted,
    listAppsFormatted,
    syncApp,
    deployApp,
    undeployApp,
    statusApp,
    logsApp,
    initApp,
    secretsPut,
    secretsList,
    secretsDelete,
    executeAppDatabaseSql,
    exportAppDatabase,
    restoreAppDatabase,
    wantsJsonOutput,
    dev,
    build,
    installApp,
    uninstallApp,
    cloneManagedAppCommand,
    runGitCredentialHelper,
    getAppApiSpec,
    requestAppApi,
    formatAppResponse,
} from './index.js';

export function registerAppCommands(program: Command): void {
    const appCommand = program.command('app').description('Manage Bkper Apps');

    appCommand
        .command('init [name]')
        .description(
            'Scaffold a new App; first eligible sync may use Bkper-managed source'
        )
        .action((name: string | undefined) =>
            withAction(
                'initializing app',
                async () => {
                    await initApp(name);
                },
                { skipSetup: true }
            )()
        );

    appCommand
        .command('clone <appId> [path]')
        .description('Clone Bkper-managed source without installing dependencies')
        .action((appId: string, destination: string | undefined) =>
            withAction(
                'cloning managed app source',
                async () => {
                    await cloneManagedAppCommand(appId, destination);
                },
                { skipSetup: true }
            )()
        );

    appCommand
        .command('git-credential <appId> [operation]')
        .description('Internal noninteractive credential helper for Bkper-managed source')
        .action((appId: string, operation: string | undefined) =>
            withAction(
                'running git credential helper',
                async () => {
                    // Git appends get|store|erase to the configured helper command.
                    const exitCode = await runGitCredentialHelper({
                        appId,
                        operation: operation ?? 'get',
                    });
                    if (exitCode !== 0) {
                        process.exit(exitCode);
                    }
                },
                { skipSetup: true }
            )()
        );

    appCommand
        .command('get <appId>')
        .description('Get an app by ID')
        .action((appId: string) =>
            withAction('getting app', async () => {
                renderItem(await getAppFormatted(appId));
            })()
        );

    appCommand
        .command('list')
        .description('List apps you have access to, or the apps installed in a book')
        .option('-b, --book <bookId>', 'List the apps installed in this book')
        .action(options =>
            withAction('listing apps', async () => {
                const result = await listAppsFormatted(options.book);
                renderList(result);
            })()
        );

    appCommand
        .command('sync')
        .description('Sync App config after verifying committed source is stored')
        .action(
            withAction('syncing app', async () => {
                const result = await syncApp();
                console.log(`Synced ${result.id} (${result.action})`);
            })
        );

    appCommand
        .command('deploy')
        .description('Deploy the existing local build after verifying stored source')
        .option('-p, --preview', 'Deploy to preview environment')
        .action(options =>
            withAction(
                'deploying app',
                async () => {
                    await deployApp(options);
                },
                { skipSetup: true }
            )()
        );

    appCommand
        .command('undeploy')
        .description('Remove app from Bkper Platform')
        .option('-p, --preview', 'Remove from preview environment')
        .option('--delete-data', 'Permanently delete all associated data (requires confirmation)')
        .option('--force', 'Skip confirmation prompts (use with --delete-data for automation)')
        .action(options =>
            withAction(
                'undeploying app',
                async () => {
                    await undeployApp(options);
                },
                { skipSetup: true }
            )()
        );

    appCommand
        .command('status [appId]')
        .description('Show deployment status')
        .action((appId: string | undefined) =>
            withAction(
                'getting app status',
                async () => {
                    await statusApp(appId);
                },
                { skipSetup: true }
            )()
        );

    appCommand
        .command('logs [appId]')
        .description('View recent app logs')
        .option('--since <time>', 'ISO8601 or relative lower bound such as 5m, 1h, or 15d')
        .option('--until <time>', 'ISO8601 or relative upper bound such as 5m, 1h, or 15d')
        .option('--last <n>', 'Show newest N requests after filters', value => Number.parseInt(value, 10))
        .option('-p, --preview', 'Query preview logs instead of production logs')
        .option('-w, --web', 'Filter to normal web/API requests')
        .option('-e, --events', 'Filter to /events requests')
        .option('--level <level>', 'Minimum log level threshold: info, warn, or error')
        .option('--status-code <code>', 'Filter by HTTP status code', value => Number.parseInt(value, 10))
        .action((appId: string | undefined, options, command) =>
            withAction(
                'getting app logs',
                async () => {
                    await logsApp(options, {}, command, appId);
                },
                { skipSetup: true }
            )()
        );

    appCommand
        .command('dev')
        .description('Start the worker runtime for local development')
        .option('--sp, --server-port <port>', 'Server simulation port', '8787')
        .option(
            '--cp, --client-port <port>',
            'Client dev server port for local static assets',
            '5173'
        )
        .action(options =>
            withAction(
                'starting dev server',
                async () => {
                    setupBkper();
                    await dev({
                        serverPort: parseInt(options.serverPort, 10),
                        clientPort: parseInt(options.clientPort, 10),
                    });
                },
                { skipSetup: true }
            )()
        );

    appCommand
        .command('build')
        .description('Build worker bundles for deployment')
        .action(
            withAction(
                'building app',
                async () => {
                    await build();
                },
                { skipSetup: true }
            )
        );

    // Secrets subcommands
    const secretsCommand = appCommand.command('secrets').description('Manage app secrets');

    secretsCommand
        .command('put <name>')
        .description('Set a secret value')
        .option('-p, --preview', 'Set in preview environment')
        .action((name: string, options) =>
            withAction(
                'setting secret',
                async () => {
                    await secretsPut(name, options);
                },
                { skipSetup: true }
            )()
        );

    secretsCommand
        .command('list')
        .description('List all secrets')
        .option('-p, --preview', 'List from preview environment')
        .action(options =>
            withAction(
                'listing secrets',
                async () => {
                    await secretsList(options);
                },
                { skipSetup: true }
            )()
        );

    secretsCommand
        .command('delete <name>')
        .description('Delete a secret')
        .option('-p, --preview', 'Delete from preview environment')
        .action((name: string, options) =>
            withAction(
                'deleting secret',
                async () => {
                    await secretsDelete(name, options);
                },
                { skipSetup: true }
            )()
        );

    // Database subcommands
    const dbCommand = appCommand
        .command('db')
        .description("Run SQL on, export and restore the app's database (preview by default)");

    dbCommand
        .command('execute [sql]')
        .description('Run SQL on the app database (or pipe it via stdin); production is read-only')
        .option('--production', 'Use the production database (reads only)')
        .action((sql: string | undefined, options, command: Command) =>
            withAction(
                'executing SQL on app database',
                async () => {
                    await executeAppDatabaseSql(sql, {
                        production: options.production,
                        json: wantsJsonOutput(command),
                    });
                },
                { skipSetup: true }
            )()
        );

    dbCommand
        .command('export')
        .description('Download a SQL dump of the app database')
        .option('--production', 'Use the production database')
        .option('-o, --output <path>', 'File to write (default: <appId>-<env>-<timestamp>.sql)')
        .action(options =>
            withAction(
                'exporting app database',
                async () => {
                    await exportAppDatabase(options);
                },
                { skipSetup: true }
            )()
        );

    dbCommand
        .command('restore')
        .description('Restore the app database in place to a point in time, and print its undo')
        .option('--to <timestamp>', 'ISO 8601 time to restore to')
        .option('--bookmark <bookmark>', 'Bookmark to restore to')
        .option('--production', 'Use the production database')
        .option('--force', 'Skip the confirmation prompt')
        .action(options =>
            withAction(
                'restoring app database',
                async () => {
                    await restoreAppDatabase(options);
                },
                { skipSetup: true }
            )()
        );

    // App API
    const apiCommand = appCommand
        .command('api')
        .description("Read an app's OpenAPI spec and call its API");

    apiCommand
        .command('spec <appId>')
        .description("Print the app's OpenAPI spec (/openapi.json)")
        .option('-p, --preview', 'Use the preview environment')
        .action((appId: string, options) =>
            withAction('getting app API spec', async () => {
                renderItem(await getAppApiSpec(appId, { preview: options.preview }));
            })()
        );

    apiCommand
        .command('request <appId> <path>')
        .description("Send a request to the app's API, as the signed-in user")
        .option('-X, --method <method>', 'HTTP method (default: GET, or POST when data is sent)')
        .option('-d, --data <json>', 'JSON request body (or pipe it via stdin)')
        .option('-p, --preview', 'Use the preview environment')
        .action((appId: string, path: string, options) =>
            withAction('requesting app API', async () => {
                const data = options.data ?? (await readStdin()) ?? undefined;
                const body = await requestAppApi(appId, path, {
                    method: options.method,
                    data,
                    preview: options.preview,
                });
                const output = formatAppResponse(body, isInteractiveOutput());
                if (output !== undefined) console.log(output);
            })()
        );

    // Install/Uninstall
    appCommand
        .command('install <appId>')
        .description('Install an app into a book')
        .option('-b, --book <bookId>', 'Book ID')
        .action((appId: string, options) =>
            withAction('installing app', async () => {
                throwIfErrors(validateRequiredOptions(options, [{ name: 'book', flag: '--book' }]));
                const integration = await installApp(options.book, appId);
                renderItem(integration.json());
            })()
        );

    appCommand
        .command('uninstall <appId>')
        .description('Uninstall an app from a book')
        .option('-b, --book <bookId>', 'Book ID')
        .action((appId: string, options) =>
            withAction('uninstalling app', async () => {
                throwIfErrors(validateRequiredOptions(options, [{ name: 'book', flag: '--book' }]));
                const integration = await uninstallApp(options.book, appId);
                renderItem(integration.json());
            })()
        );
}
