import * as readline from 'readline';
import fs from 'fs';
import path from 'path';
import { getStoredOAuthToken } from '../../auth/local-auth-service.js';
import { createPlatformClient } from '../../platform/client.js';
import { createAssetManifest, readAssetFiles } from './bundler.js';
import { handleError, loadAppConfig, loadSourceDeploymentConfig } from './config.js';
import { MIGRATIONS_DIR, readMigrations, type Migration } from './migrations.js';
import {prepareManagedDeploySource, type DeploySourceMetadata} from './source-workflow.js';
import type {
    AppStatus,
    DeployDatabaseResult,
    DeployOptions,
    Environment,
    SourceDeploymentConfig,
    UndeployResult,
} from './types.js';

interface StatusPlatformClient {
    GET(
        path: '/api/apps/{appId}',
        init: { params: { path: { appId: string } } }
    ): Promise<{ data?: AppStatus; error?: unknown }>;
}

interface StatusCommandDependencies {
    loadAppConfig: typeof loadAppConfig;
    getStoredOAuthToken: typeof getStoredOAuthToken;
    createPlatformClient(token?: string): StatusPlatformClient;
    handleError: typeof handleError;
    exit(code?: number): never;
}

function getStatusDependencies(
    overrides: Partial<StatusCommandDependencies> = {}
): StatusCommandDependencies {
    return {
        loadAppConfig,
        getStoredOAuthToken,
        createPlatformClient,
        handleError,
        exit(code?: number): never {
            process.exit(code);
        },
        ...overrides,
    };
}

interface PlatformDeployMetadata {
    bindings?: {
        kv_namespaces?: Array<{ binding: string }>;
        d1_databases?: Array<{ binding: 'DB' }>;
        r2_buckets?: Array<{ binding: 'BUCKET' }>;
    };
    compatibility_date?: string;
    source?: DeploySourceMetadata;
}

// =============================================================================
// Deploy
// =============================================================================

/**
 * Deploys the app to the Bkper Platform.
 *
 * @param options Deploy options
 */
export async function deployApp(options: DeployOptions = {}): Promise<void> {
    // 1. Load bkper.yaml/json to get app ID
    let config: bkper.App;
    try {
        config = loadAppConfig();
    } catch {
        console.error('Error: bkper.yaml or bkper.json not found');
        process.exit(1);
    }

    if (!config?.id) {
        console.error('Error: App config is missing "id" field');
        process.exit(1);
    }

    // 4. Load deployment configuration from bkper.yaml
    const deploymentConfig = loadSourceDeploymentConfig();
    if (!deploymentConfig) {
        console.error('Error: No deployment configuration found in bkper.yaml');
        console.error('Expected deployment section with server entry point');
        process.exit(1);
    }

    let migrations: Migration[];
    try {
        migrations = readDeployMigrations(deploymentConfig, process.cwd());
    } catch (error) {
        console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
        process.exit(1);
    }

    // 5. Push managed source before reading existing local build outputs.
    console.log('Verifying stored source...');
    const deploySource = await prepareManagedDeploySource({appId: config.id});

    // 6. Resolve build outputs
    let resolvedPaths: { bundleDir: string; bundlePath: string; assetsDir?: string };
    try {
        resolvedPaths = resolveSourceDeployPaths(deploymentConfig);
    } catch (error) {
        console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
        process.exit(1);
    }
    const { bundleDir, bundlePath, assetsDir } = resolvedPaths;

    // 6. Validate bundle outputs exist
    if (!fs.existsSync(bundleDir) || !fs.existsSync(bundlePath)) {
        console.error(
            "No build output found. Run your project's build script first."
        );
        process.exit(1);
    }

    console.log(`Reading bundle from ${bundlePath}...`);
    const bundle = fs.readFileSync(bundlePath);
    const bundleSizeKB = (bundle.length / 1024).toFixed(2);
    console.log(`Bundle size: ${bundleSizeKB} KB`);

    // 8. Validate and create asset manifest if configured
    let assetManifest: Record<string, { hash: string; size: number }> | undefined;
    let assetFiles: Record<string, string> | undefined;
    if (assetsDir) {
        if (!fs.existsSync(assetsDir)) {
            console.error(`Error: Assets directory not found: ${assetsDir}`);
            console.error('Please ensure assets are built or update bkper.yaml');
            process.exit(1);
        }

        console.log(`Creating asset manifest from ${assetsDir}...`);
        try {
            assetManifest = await createAssetManifest(assetsDir);
            const assetCount = Object.keys(assetManifest).length;
            console.log(`  ${assetCount} assets found`);

            // Read asset file contents for upload
            console.log(`Reading asset file contents...`);
            assetFiles = await readAssetFiles(assetsDir);
            const totalSizeMB =
                Object.values(assetFiles).reduce((sum, base64) => {
                    return sum + base64.length * 0.75; // base64 is ~1.33x original size
                }, 0) /
                1024 /
                1024;
            console.log(`  Total size: ${totalSizeMB.toFixed(2)} MB`);
        } catch (err) {
            console.error('Error processing assets:', err instanceof Error ? err.message : err);
            process.exit(1);
        }
    }

    // 9. Create client using stored auth if available. If not, allow an external
    // proxy to inject auth or let the API return a clear authentication error.
    const token = await getStoredOAuthToken();
    const client = createPlatformClient(token);

    // 10. Call Platform API
    const env: Environment = options.preview ? 'preview' : 'production';
    console.log(`Deploying app to ${env}...`);

    const queryParams: { env: Environment } = { env };
    const metadata = buildPlatformDeployMetadata(deploymentConfig, deploySource);

    const formData = buildDeployFormData({
        bundle,
        metadata,
        assetManifest,
        assetFiles,
        migrations,
    });

    // Note: Do NOT set Content-Type header manually - fetch will set it automatically
    // with the proper boundary when using FormData
    const { data, error } = await client.POST('/api/apps/{appId}/deploy', {
        params: {
            path: { appId: config.id },
            query: queryParams,
        },
        body: formData as unknown as string,
        bodySerializer: body => body as unknown as globalThis.ReadableStream,
    });

    if (error) {
        handleError(error);
    }

    if (!data) {
        console.error('Error: Unexpected empty response');
        process.exit(1);
    }

    console.log(`\nDeployed app to ${env}`);
    console.log(`  URL: ${data.url}`);
    console.log(`  Script: ${data.scriptName}`);
    if (data.source) {
        console.log('  Source: managed');
        console.log(`  Branch: ${data.source.declaredBranch}`);
        console.log(`  Verified SHA: ${data.source.verifiedSha}`);
        console.log(`  Actor: ${data.source.actorId}`);
        console.log(`  Server time: ${data.updatedAt}`);
    }
    if (data.database) {
        renderDeployDatabase(data.database);
    }
}

/**
 * Reads the migrations to send with a deploy. They need the DB service, so
 * migrations without DB declared are refused rather than silently skipped.
 */
export function readDeployMigrations(
    deploymentConfig: SourceDeploymentConfig,
    projectRoot: string
): Migration[] {
    const migrations = readMigrations(projectRoot);
    if (migrations.length > 0 && !hasDatabase(deploymentConfig)) {
        throw new Error(
            `Found ${MIGRATIONS_DIR}/*.sql files but no database: add DB to deployment.services in bkper.yaml`
        );
    }
    return migrations;
}

export function buildDeployFormData(parts: {
    bundle: Buffer;
    metadata?: PlatformDeployMetadata;
    assetManifest?: Record<string, { hash: string; size: number }>;
    assetFiles?: Record<string, string>;
    migrations: Migration[];
}): FormData {
    const formData = new FormData();
    formData.append('bundle', new Blob([parts.bundle], { type: 'application/javascript+module' }));
    if (parts.metadata) {
        formData.append('metadata', JSON.stringify(parts.metadata));
    }
    if (parts.assetManifest) {
        formData.append('assetManifest', JSON.stringify(parts.assetManifest));
    }
    if (parts.assetFiles) {
        formData.append('assetFiles', JSON.stringify(parts.assetFiles));
    }
    if (parts.migrations.length > 0) {
        formData.append('migrations', JSON.stringify(parts.migrations));
    }
    return formData;
}

export function renderDeployDatabase(database: DeployDatabaseResult): void {
    if (database.appliedMigrations.length > 0) {
        console.log(`  Applied migrations: ${database.appliedMigrations.join(', ')}`);
    } else {
        console.log('  No pending migrations');
    }
    if (database.restorePoint) {
        console.log(`  Restore point: ${database.restorePoint}`);
    }
}

function hasDatabase(deploymentConfig: SourceDeploymentConfig): boolean {
    return deploymentConfig.services?.includes('DB') === true;
}

export function resolveSourceDeployPaths(
    deploymentConfig: SourceDeploymentConfig
): { bundleDir: string; bundlePath: string; assetsDir?: string } {
    if (!deploymentConfig.server) {
        throw new Error('No server worker configured');
    }

    const bundleDir = path.resolve('dist/server');
    const bundlePath = path.join(bundleDir, 'index.js');
    const assetsDir = deploymentConfig.client ? path.resolve('dist/client') : undefined;

    return { bundleDir, bundlePath, assetsDir };
}

export function buildPlatformDeployMetadata(
    deploymentConfig: SourceDeploymentConfig,
    source?: DeploySourceMetadata
): PlatformDeployMetadata | undefined {
    const metadata: PlatformDeployMetadata = {};
    const kvBindings = deploymentConfig.services
        ?.filter(service => service === 'KV')
        .map(binding => ({ binding }));

    if (kvBindings && kvBindings.length > 0) {
        metadata.bindings = { kv_namespaces: kvBindings };
    }
    if (hasDatabase(deploymentConfig)) {
        metadata.bindings = { ...metadata.bindings, d1_databases: [{ binding: 'DB' }] };
    }
    if (deploymentConfig.services?.includes('BUCKET')) {
        metadata.bindings = { ...metadata.bindings, r2_buckets: [{ binding: 'BUCKET' }] };
    }

    if (deploymentConfig.compatibilityDate) {
        metadata.compatibility_date = deploymentConfig.compatibilityDate;
    }
    if (source) {
        metadata.source = source;
    }

    return metadata.bindings || metadata.compatibility_date || metadata.source
        ? metadata
        : undefined;
}

function renderActiveSource(
    source:
        | {
              mode: 'managed';
              verifiedSha: string;
              declaredBranch: string;
              actorId: string;
          }
        | undefined
): void {
    if (!source) return;
    console.log('  Source: managed');
    console.log(`  Verified SHA: ${source.verifiedSha}`);
    console.log(`  Branch: ${source.declaredBranch}`);
    console.log(`  Actor: ${source.actorId}`);
}

// =============================================================================
// Undeploy
// =============================================================================

/**
 * Prompts user to confirm data deletion by typing the app ID.
 *
 * @param appId - The app ID that must be typed to confirm
 * @returns true if confirmed, false otherwise
 */
async function confirmDeletion(appId: string): Promise<boolean> {
    const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout,
    });

    return new Promise(resolve => {
        rl.question(
            `\nWARNING: This will permanently delete all data for '${appId}'.\nType the app name to confirm: `,
            answer => {
                rl.close();
                resolve(answer === appId);
            }
        );
    });
}

/**
 * Removes the app from the Bkper Platform.
 *
 * @param options Undeploy options
 */
export async function undeployApp(options: DeployOptions = {}): Promise<void> {
    // 1. Load bkper.yaml/json to get app ID
    let config: bkper.App;
    try {
        config = loadAppConfig();
    } catch {
        console.error('Error: bkper.yaml or bkper.json not found');
        process.exit(1);
    }

    if (!config?.id) {
        console.error('Error: App config is missing "id" field');
        process.exit(1);
    }

    // 3. Handle --delete-data confirmation
    if (options.deleteData && !options.force) {
        const confirmed = await confirmDeletion(config.id);
        if (!confirmed) {
            console.log('Data deletion cancelled.');
            return;
        }
    }

    // 4. Create client using stored auth if available. If not, allow an external
    // proxy to inject auth or let the API return a clear authentication error.
    const token = await getStoredOAuthToken();
    const client = createPlatformClient(token);

    // 5. Call Platform API
    const env: Environment = options.preview ? 'preview' : 'production';
    console.log(`Removing app from ${env}...`);

    // Build query params
    const queryParams: { env: Environment; deleteData?: boolean } = {
        env,
    };
    if (options.deleteData) {
        queryParams.deleteData = true;
    }

    const { data, error } = await client.DELETE('/api/apps/{appId}', {
        params: {
            path: { appId: config.id },
            query: queryParams,
        },
    });

    if (error) {
        handleError(error);
    }

    if (!data) {
        console.error('Error: Unexpected empty response');
        process.exit(1);
    }

    renderUndeployResult(data, env);
}

export function renderUndeployResult(result: UndeployResult, env: Environment): void {
    console.log(`\nRemoved app from ${env}`);
    if (result.dataDeleted === undefined) {
        return;
    }
    const kept = result.keptBindings ?? [];
    const failed = result.failedBindings ?? [];
    const retry = `bkper app undeploy${env === 'preview' ? ' --preview' : ''} --delete-data`;
    if (result.dataDeleted && kept.length === 0) {
        console.log('All associated data has been permanently deleted.');
        return;
    }
    if (kept.length === 0 && failed.length === 0) {
        console.log(`Could not delete the app's data. Run \`${retry}\` to try again.`);
        return;
    }
    console.log(
        `Associated data has been permanently deleted, except ${[...kept, ...failed].join(', ')}.`
    );
    for (const binding of kept) {
        console.log(
            `  Kept ${binding} because it still has files. A later deploy binds it again.`
        );
    }
    for (const binding of failed) {
        console.log(`  Could not delete ${binding}. Run \`${retry}\` to try again.`);
    }
}

// =============================================================================
// Status
// =============================================================================

function resolveStatusAppId(
    appId: string | undefined,
    dependencies: StatusCommandDependencies
): string {
    const explicitAppId = appId?.trim();
    if (explicitAppId) {
        return explicitAppId;
    }

    let config: bkper.App;
    try {
        config = dependencies.loadAppConfig();
    } catch {
        console.error('Error: bkper.yaml or bkper.json not found');
        return dependencies.exit(1);
    }

    if (!config?.id) {
        console.error('Error: App config is missing "id" field');
        return dependencies.exit(1);
    }

    return config.id;
}

/**
 * Shows the deployment status for an explicit app ID or the current app config.
 */
export async function statusApp(
    appId?: string,
    overrides: Partial<StatusCommandDependencies> = {}
): Promise<void> {
    const dependencies = getStatusDependencies(overrides);
    const resolvedAppId = resolveStatusAppId(appId, dependencies);

    // Create client using stored auth if available. If not, allow an external
    // proxy to inject auth or let the API return a clear authentication error.
    const token = await dependencies.getStoredOAuthToken();
    const client = dependencies.createPlatformClient(token);

    console.log(`Fetching status for ${resolvedAppId}...`);

    const { data, error } = await client.GET('/api/apps/{appId}', {
        params: {
            path: { appId: resolvedAppId },
        },
    });

    if (error) {
        dependencies.handleError(error);
    }

    if (!data) {
        console.error('Error: Unexpected empty response');
        return dependencies.exit(1);
    }

    console.log(`\nApp: ${data.appId}\n`);

    console.log('Production:');
    if (data.prod?.deployed) {
        console.log(`  App: ${data.prod.url} (deployed ${data.prod.updatedAt})`);
        renderActiveSource(data.prod.source);
    } else {
        console.log('  App: (not deployed)');
    }

    console.log('\nPreview:');
    if (data.preview?.deployed) {
        console.log(`  App: ${data.preview.url} (deployed ${data.preview.updatedAt})`);
        renderActiveSource(data.preview.source);
    } else {
        console.log('  App: (not deployed)');
    }
}
