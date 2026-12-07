// =============================================================================
// Types
// =============================================================================

export type {
    DeployOptions,
    DbExecuteOptions,
    DbExportOptions,
    DbOptions,
    DbRestoreOptions,
    DeployResult,
    Environment,
    HandlerType,
    LogEntry,
    LogLevel,
    LogsMeta,
    LogsOptions,
    LogsOutputMode,
    LogsResponse,
    SecretsOptions,
    SyncResult,
    UndeployResult,
} from './types.js';

export type { DevOptions } from './dev.js';

// =============================================================================
// Functions
// =============================================================================

// Get
export { getApp, getAppFormatted } from './get.js';

// List
export { listApps, listAppsFormatted } from './list.js';

// App API
export { formatAppResponse, getAppApiSpec, requestAppApi } from './api.js';
export type { AppApiDependencies, AppApiRequestOptions, AppApiTarget } from './api.js';

// Sync (CRUD)
export { createApp, syncApp, updateApp } from './sync.js';

// Deploy
export { deployApp, statusApp, undeployApp } from './deploy.js';
export {prepareManagedDeploySource, syncManagedAppSource} from './source-workflow.js';

//Logs
export {
    buildLogsQuery,
    logsApp,
    renderLogsResponse,
    requestAppLogs,
    resolveLogsHandler,
    resolveLogsOutputMode,
} from './logs.js';

// Dev
export { dev } from './dev.js';

// Build
export { build } from './build.js';

// Init
export { initApp } from './init.js';

// Managed Git / Artifacts source plumbing
export {
    cloneManagedApp,
    cloneManagedAppCommand,
    configureManagedOrigin,
    detectSourceMode,
    ensureGitInitialized,
    ensurePendingSourceMarker,
    pushCurrentBranchSafe,
    requireManagedGitPreflight,
    runGitCredentialHelper,
    writeManagedSourceMarker,
} from './git/index.js';

// Secrets
export { secretsDelete, secretsList, secretsPut } from './secrets.js';

// Database
export {
    executeAppDatabaseSql,
    exportAppDatabase,
    renderQueryResult,
    restoreAppDatabase,
    wantsJsonOutput,
} from './db.js';
export type { DbDependencies } from './db.js';

// Install/Uninstall
export { installApp } from './install.js';
export { uninstallApp } from './uninstall.js';
