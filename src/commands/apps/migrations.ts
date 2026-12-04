import fs from 'fs';
import path from 'path';

export const MIGRATIONS_DIR = 'migrations';

export interface Migration {
    name: string;
    sql: string;
}

/**
 * A migration name is a plain, non-hidden `*.sql` file name: no path separators.
 */
export function isMigrationFileName(name: string): boolean {
    return /^[^./\\][^/\\]*\.sql$/.test(name);
}

/**
 * Reads the app's `migrations/*.sql` files (top level only), sorted by name.
 * Returns an empty list when the folder does not exist.
 */
export function readMigrations(projectRoot: string): Migration[] {
    const dir = path.join(projectRoot, MIGRATIONS_DIR);
    if (!fs.existsSync(dir)) {
        return [];
    }

    return fs
        .readdirSync(dir, { withFileTypes: true })
        .filter(entry => entry.isFile() && isMigrationFileName(entry.name))
        .map(entry => entry.name)
        .sort()
        .map(name => ({ name, sql: fs.readFileSync(path.join(dir, name), 'utf8') }));
}
