import fs from 'fs';
import path from 'path';
import * as tar from 'tar';
import * as YAML from 'yaml';
import { ensureGitInitialized } from './git/inspect.js';

// =============================================================================
// Constants
// =============================================================================

const TEMPLATE_REPO = 'bkper/bkper-app-template';
const TEMPLATE_BRANCH = 'main';

export interface AppInitTarget {
    appName: string;
    targetDir: string;
    displayTarget: string;
}

const ALLOWED_CURRENT_DIRECTORY_ENTRIES = new Set(['.git', '.gitignore', '.gitattributes', '.pi']);
const AGENT_GUIDANCE_MARKERS = [
    '<!-- APP_STANDARDS:START -->',
    '<!-- APP_STANDARDS:END -->',
    '<!-- APP_SPECIFICS:START -->',
    '<!-- APP_SPECIFICS:END -->',
] as const;

export function resolveInitTarget(name: string | undefined, cwd = process.cwd()): AppInitTarget {
    if (name) {
        return {
            appName: name,
            targetDir: path.resolve(cwd, name),
            displayTarget: name,
        };
    }

    const targetDir = path.resolve(cwd);
    return {
        appName: path.basename(targetDir),
        targetDir,
        displayTarget: '.',
    };
}

export function assertInitTargetAvailable(target: AppInitTarget): void {
    if (!fs.existsSync(target.targetDir)) {
        return;
    }

    const unsafeEntries = fs
        .readdirSync(target.targetDir)
        .filter(entry => !ALLOWED_CURRENT_DIRECTORY_ENTRIES.has(entry))
        .sort();

    if (unsafeEntries.length > 0) {
        const targetLabel =
            target.displayTarget === '.'
                ? 'Current directory'
                : `Directory '${target.displayTarget}'`;
        throw new Error(
            `${targetLabel} contains files that are not safe to overwrite: ${unsafeEntries.join(', ')}`
        );
    }
}

// =============================================================================
// Validation
// =============================================================================

export function validateAgentGuidance(contents: string): string[] {
    const lines = contents.split(/\r?\n/).map(line => line.trim());
    const failures: string[] = [];
    const malformedLines = lines.filter(
        line =>
            /<!--.*APP_(?:STANDARDS|SPECIFICS)/.test(line) &&
            !AGENT_GUIDANCE_MARKERS.some(marker => marker === line)
    );

    if (malformedLines.length > 0) {
        failures.push(`Malformed agent guidance marker: ${malformedLines.join(', ')}`);
    }

    const markerIndexes = AGENT_GUIDANCE_MARKERS.map(marker =>
        lines.flatMap((line, index) => (line === marker ? [index] : []))
    );

    for (let index = 0; index < AGENT_GUIDANCE_MARKERS.length; index += 1) {
        if (markerIndexes[index].length !== 1) {
            failures.push(`AGENTS.md must contain exactly one ${AGENT_GUIDANCE_MARKERS[index]}`);
        }
    }

    if (
        markerIndexes.every(indexes => indexes.length === 1) &&
        !markerIndexes.every(
            (indexes, index) => index === 0 || markerIndexes[index - 1][0] < indexes[0]
        )
    ) {
        failures.push(
            `AGENTS.md markers must appear in this order: ${AGENT_GUIDANCE_MARKERS.join(', ')}`
        );
    }

    return failures;
}

export function getAgentGuidanceDisplayPath(target: AppInitTarget): string {
    return target.displayTarget === '.'
        ? './AGENTS.md'
        : `./${target.displayTarget}/AGENTS.md`;
}

function assertTemplateAgentGuidance(projectDir: string): void {
    const agentsPath = path.join(projectDir, 'AGENTS.md');
    if (!fs.existsSync(agentsPath)) {
        throw new Error('AGENTS.md is missing');
    }

    const failures = validateAgentGuidance(fs.readFileSync(agentsPath, 'utf8'));
    if (failures.length > 0) {
        throw new Error(failures.join('; '));
    }
}

/**
 * Validates that the app name is an app id Bkper accepts when the app is first synced.
 * Rules: 3-40 characters, starts with a lowercase letter, only lowercase letters, digits,
 * and single hyphens, and does not end with a hyphen, -dev, or -preview.
 * Bkper also reserves some names, such as app or api, and reports them on sync.
 */
export function validateAppName(name: string): { valid: boolean; error?: string } {
    if (!name || name.trim().length === 0) {
        return { valid: false, error: 'App name cannot be empty' };
    }

    if (!/^[a-z]/.test(name)) {
        return { valid: false, error: 'App name must start with a lowercase letter' };
    }

    if (!/^[a-z0-9-]+$/.test(name)) {
        return {
            valid: false,
            error: 'App name can only contain lowercase letters, numbers, and hyphens',
        };
    }

    if (name.length < 3 || name.length > 40) {
        return { valid: false, error: 'App name must be 3 to 40 characters long' };
    }

    if (name.includes('--') || name.endsWith('-')) {
        return {
            valid: false,
            error: 'App name cannot have consecutive hyphens or end with a hyphen',
        };
    }

    // These suffixes would collide with the app's own environment subdomains.
    if (name.endsWith('-dev') || name.endsWith('-preview')) {
        return { valid: false, error: 'App name cannot end with -dev or -preview' };
    }

    return { valid: true };
}

// =============================================================================
// Template Download
// =============================================================================

/**
 * Downloads and extracts the template tarball from GitHub.
 */
export async function downloadTemplate(
    targetDir: string,
    fetchTemplate: (url: string, init: RequestInit) => Promise<Response> = fetch
): Promise<void> {
    const tarballUrl = `https://github.com/${TEMPLATE_REPO}/archive/refs/heads/${TEMPLATE_BRANCH}.tar.gz`;

    const response = await fetchTemplate(tarballUrl, {
        headers: {
            'User-Agent': 'bkper-cli',
        },
    });

    if (!response.ok) {
        throw new Error(`Failed to download template: ${response.statusText}`);
    }

    // Read the whole archive before extracting: Node's undici crashes if the server closes the connection while
    // the extractor's backpressure keeps a streamed body paused.
    const archive = new Uint8Array(await response.arrayBuffer());

    fs.mkdirSync(targetDir, { recursive: true });

    await extractTemplateArchive(archive, targetDir);
}

/**
 * Extracts a GitHub branch tarball into targetDir, without its top-level folder and keeping existing files.
 */
export async function extractTemplateArchive(
    archive: Uint8Array,
    targetDir: string
): Promise<void> {
    await tar.extract({
        input: archive,
        cwd: targetDir,
        keep: true,
        strip: 1, // Remove the "bkper-app-template-main" prefix
    });
}

// =============================================================================
// Project Configuration
// =============================================================================

function detectIndent(content: string): number {
    return content.match(/^( +)\S/m)?.[1]?.length ?? 2;
}

/**
 * Updates the bkper.yaml file with the new app name, editing it in place so comments, blank lines, quoting and
 * indentation stay as the template has them.
 */
export function updateBkperYaml(projectDir: string, appName: string): void {
    const yamlPath = path.join(projectDir, 'bkper.yaml');

    if (!fs.existsSync(yamlPath)) {
        throw new Error('bkper.yaml not found in template');
    }

    const content = fs.readFileSync(yamlPath, 'utf8');
    const doc = YAML.parseDocument(content);

    YAML.visit(doc, {
        Scalar(_key, node) {
            if (typeof node.value === 'string' && node.value.includes('my-app')) {
                node.value = node.value.replace(/my-app/g, appName);
            }
        },
    });

    doc.set('id', appName);

    if (doc.has('name')) {
        doc.set(
            'name',
            appName
                .split('-')
                .map(word => word.charAt(0).toUpperCase() + word.slice(1))
                .join(' ')
        );
    }

    fs.writeFileSync(yamlPath, doc.toString({ indent: detectIndent(content) }), 'utf8');
}

/**
 * Replaces the placeholder app id 'my-app' in server source files.
 */
export function updateEventHandlers(projectDir: string, appName: string): void {
    const serverDir = path.join(projectDir, 'server/src');
    if (!fs.existsSync(serverDir)) {
        return;
    }

    function processDir(dir: string) {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const fullPath = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                processDir(fullPath);
            } else if (entry.name.endsWith('.ts')) {
                let content = fs.readFileSync(fullPath, 'utf8');
                const original = content;
                content = content.replace(/(['"])my-app\1/g, `$1${appName}$1`);
                if (content !== original) {
                    fs.writeFileSync(fullPath, content, 'utf8');
                }
            }
        }
    }

    processDir(serverDir);
}

/**
 * Updates package metadata files with the new app name.
 */
function isJsonObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function updatePackageJson(projectDir: string, appName: string): void {
    const packagePath = path.join(projectDir, 'package.json');

    if (!fs.existsSync(packagePath)) {
        throw new Error('package.json not found in template');
    }

    const content = fs.readFileSync(packagePath, 'utf8');
    const pkg: unknown = JSON.parse(content);
    if (!isJsonObject(pkg)) {
        throw new Error('package.json must contain a JSON object');
    }

    pkg.name = appName;
    fs.writeFileSync(packagePath, JSON.stringify(pkg, null, detectIndent(content)) + '\n', 'utf8');
}

function updatePackageLockJson(projectDir: string, appName: string): void {
    const packageLockPath = path.join(projectDir, 'package-lock.json');
    if (!fs.existsSync(packageLockPath)) {
        return;
    }

    const content = fs.readFileSync(packageLockPath, 'utf8');
    const packageLock: unknown = JSON.parse(content);
    if (!isJsonObject(packageLock)) {
        throw new Error('package-lock.json must contain a JSON object');
    }

    const packages = packageLock.packages;
    if (!isJsonObject(packages) || !isJsonObject(packages[''])) {
        throw new Error('package-lock.json must contain root package metadata');
    }

    packageLock.name = appName;
    packages[''].name = appName;
    fs.writeFileSync(packageLockPath, JSON.stringify(packageLock, null, detectIndent(content)) + '\n', 'utf8');
}

export function updatePackageMetadata(projectDir: string, appName: string): void {
    updatePackageJson(projectDir, appName);
    updatePackageLockJson(projectDir, appName);
}

// =============================================================================
// Public API
// =============================================================================

/**
 * Initializes a new Bkper app from the template.
 *
 * @param name - Optional name of the new app (used as app id). Defaults to the current directory name.
 */
export async function initApp(name?: string): Promise<void> {
    const initTarget = resolveInitTarget(name);

    // 1. Validate app name
    const validation = validateAppName(initTarget.appName);
    if (!validation.valid) {
        console.error(`Error: ${validation.error}`);
        process.exit(1);
    }

    // 2. Check target safety
    try {
        assertInitTargetAvailable(initTarget);
    } catch (err) {
        console.error('Error:', err instanceof Error ? err.message : err);
        process.exit(1);
    }

    const targetExistsBeforeDownload = fs.existsSync(initTarget.targetDir);
    const targetDescription =
        initTarget.displayTarget === '.'
            ? 'the current directory'
            : `./${initTarget.displayTarget}`;
    console.log(`\nCreating Bkper app '${initTarget.appName}' in ${targetDescription}...\n`);

    // 3. Download template
    try {
        await downloadTemplate(initTarget.targetDir);
        console.log('  Downloaded template');
    } catch (err) {
        console.error('Error downloading template:', err instanceof Error ? err.message : err);
        if (!targetExistsBeforeDownload && fs.existsSync(initTarget.targetDir)) {
            fs.rmSync(initTarget.targetDir, { recursive: true, force: true });
        }
        process.exit(1);
    }

    // 4. Validate protected agent guidance structure before customizing the scaffold.
    try {
        assertTemplateAgentGuidance(initTarget.targetDir);
        console.log('  Validated AGENTS.md guidance');
    } catch (err) {
        console.error(
            'Error: Invalid app template agent guidance:',
            err instanceof Error ? err.message : err
        );
        if (!targetExistsBeforeDownload && fs.existsSync(initTarget.targetDir)) {
            fs.rmSync(initTarget.targetDir, { recursive: true, force: true });
        }
        process.exit(1);
    }

    // 5. Update bkper.yaml
    try {
        updateBkperYaml(initTarget.targetDir, initTarget.appName);
        console.log('  Updated bkper.yaml');
    } catch (err) {
        console.error('Error updating bkper.yaml:', err instanceof Error ? err.message : err);
        process.exit(1);
    }

    // 6. Update event handler loop guards
    try {
        updateEventHandlers(initTarget.targetDir, initTarget.appName);
        console.log('  Updated event handlers');
    } catch (err) {
        console.error('Error updating event handlers:', err instanceof Error ? err.message : err);
        process.exit(1);
    }

    // 7. Update package metadata
    try {
        updatePackageMetadata(initTarget.targetDir, initTarget.appName);
        console.log('  Updated package metadata');
    } catch (err) {
        console.error('Error updating package metadata:', err instanceof Error ? err.message : err);
        process.exit(1);
    }

    // 8. Initialize Git on main without staging or committing when not already a repo.
    try {
        const created = await ensureGitInitialized(initTarget.targetDir);
        if (created) {
            console.log('  Initialized Git repository on main');
        } else {
            console.log('  Existing Git repository preserved');
        }
    } catch (err) {
        console.log(
            '  Warning: Could not initialize Git. Run "git init -b main" manually if needed.'
        );
    }

    const enterProjectCommand =
        initTarget.displayTarget === '.' ? '' : `  cd ${initTarget.displayTarget}\n`;
    const agentGuidancePath = getAgentGuidanceDisplayPath(initTarget);

    // 9. Print success message and hand the scaffold to the active coding agent.
    console.log(`
Done! Dependencies were not installed.

Developer setup:
${enterProjectCommand}  Follow the Development section of AGENTS.md

Agent handoff:
  - Active coding agent: read ${agentGuidancePath} before making changes
  - Complete the developer setup above before development
  - Preserve APP_STANDARDS unless explicitly asked to change it
  - Maintain APP_SPECIFICS as the app purpose, behavior, domain flows, resources, routes, and implementation decisions evolve
  - Preserve both APP_STANDARDS and APP_SPECIFICS marker pairs

Next steps:
  - Review bkper.yaml: update description, ownerName, ownerWebsite, and developers
  - Replace logo-light.svg and logo-dark.svg in client/public/images/
  - Edit README.md for end users, including the app API base URL and /openapi.json link
  - Commit your changes on main, then run: bkper app sync
  - To use an external Git provider instead, add its remote before the first sync
  - Existing Apps, external remotes, and monorepos are preserved and never migrated automatically
`);
}
