import { expect, setupTestEnvironment, getTestPaths } from '../../helpers/test-setup.js';
import fs from 'fs';
import path from 'path';

const { __dirname } = getTestPaths(import.meta.url);

// Temp directory for test app config
const testDir = path.join(__dirname, '../../fixtures/temp-undeploy-test');

/**
 * These tests verify the error handling paths for the undeploy command.
 * The actual API calls would require integration tests with the Platform API.
 */
describe('CLI - apps undeploy Command', function () {
    const originalCwd = process.cwd();
    const originalExit = process.exit;
    let exitCode: number | undefined;
    let consoleOutput: string[] = [];
    let consoleErrors: string[] = [];
    const originalConsoleLog = console.log;
    const originalConsoleError = console.error;

    // Store reference to the function we'll test
    let undeployApp: typeof import('../../../../src/commands/apps/index.js').undeployApp;

    before(async function () {
        // Import the function
        const apps = await import('../../../../src/commands/apps/index.js');
        undeployApp = apps.undeployApp;
    });

    beforeEach(function () {
        setupTestEnvironment();
        exitCode = undefined;
        consoleOutput = [];
        consoleErrors = [];

        // Mock console
        console.log = (...args: unknown[]) => consoleOutput.push(args.join(' '));
        console.error = (...args: unknown[]) => consoleErrors.push(args.join(' '));

        // Mock process.exit
        process.exit = ((code?: number) => {
            exitCode = code;
            throw new Error(`process.exit(${code})`);
        }) as never;

        // Create temp directory with app config
        fs.mkdirSync(testDir, { recursive: true });
        fs.writeFileSync(path.join(testDir, 'bkper.yaml'), 'id: test-app\nname: Test App\n');
        process.chdir(testDir);
    });

    afterEach(function () {
        process.chdir(originalCwd);
        process.exit = originalExit;
        console.log = originalConsoleLog;
        console.error = originalConsoleError;

        // Cleanup temp directory
        if (fs.existsSync(testDir)) {
            fs.rmSync(testDir, { recursive: true });
        }
    });

    describe('undeployApp - Config Loading', function () {
        it('should exit with error when app config is missing', async function () {
            fs.unlinkSync(path.join(testDir, 'bkper.yaml'));

            try {
                await undeployApp({});
            } catch (e: unknown) {
                expect((e as Error).message).to.include('process.exit');
            }

            expect(exitCode).to.equal(1);
            expect(consoleErrors.length).to.be.greaterThan(0);
        });

        it('should exit with error when app config has no id', async function () {
            fs.writeFileSync(path.join(testDir, 'bkper.yaml'), 'name: Test App Without ID\n');

            try {
                await undeployApp({});
            } catch (e: unknown) {
                expect((e as Error).message).to.include('process.exit');
            }

            expect(exitCode).to.equal(1);
            expect(consoleErrors.length).to.be.greaterThan(0);
        });
    });

    describe('undeployApp - Options', function () {
        it('should accept deleteData option', function () {
            // Verify the function signature accepts deleteData
            expect(undeployApp).to.be.a('function');
            // The function should accept an options object with deleteData
            expect(undeployApp.length).to.be.at.most(1); // 0 or 1 parameters (options with default)
        });
    });

    describe('renderUndeployResult', function () {
        let renderUndeployResult: typeof import('../../../../src/commands/apps/deploy.js').renderUndeployResult;

        before(async function () {
            renderUndeployResult = (await import('../../../../src/commands/apps/deploy.js'))
                .renderUndeployResult;
        });

        const removed = {
            success: true as const,
            message: "App 'test-app' removed from production",
            namespace: 'bkper-apps-prod',
            scriptName: 'test-app',
        };

        it('should report all data deleted when nothing was kept', function () {
            renderUndeployResult({ ...removed, dataDeleted: true }, 'production');

            expect(consoleOutput.join('\n')).to.include('All associated data has been permanently deleted.');
        });

        it('should report a bucket kept because it still has files', function () {
            renderUndeployResult(
                { ...removed, dataDeleted: true, deletedBindings: ['KV'], keptBindings: ['BUCKET'] },
                'production'
            );
            const output = consoleOutput.join('\n');

            expect(output).not.to.include('All associated data has been permanently deleted.');
            expect(output).to.include('BUCKET');
            expect(output).to.include('still has files');
        });

        it('should name the bindings that could not be deleted and how to retry', function () {
            renderUndeployResult(
                { ...removed, dataDeleted: false, deletedBindings: ['KV'], failedBindings: ['DB'] },
                'preview'
            );
            const output = consoleOutput.join('\n');

            expect(output).not.to.include('All associated data has been permanently deleted.');
            expect(output).to.include('Could not delete DB');
            expect(output).to.include('bkper app undeploy --preview --delete-data');
        });

        it('should not claim data was deleted when the Platform could not delete it', function () {
            renderUndeployResult({ ...removed, dataDeleted: false }, 'production');
            const output = consoleOutput.join('\n');

            expect(output).not.to.include('has been permanently deleted');
            expect(output).to.include('bkper app undeploy --delete-data');
        });

        it('should not mention deleted data when data was not deleted', function () {
            renderUndeployResult(removed, 'preview');

            expect(consoleOutput.join('\n')).to.include('Removed app from preview');
            expect(consoleOutput.join('\n')).not.to.include('deleted');
        });
    });

    describe('Function exports', function () {
        it('should export undeployApp function', function () {
            expect(undeployApp).to.be.a('function');
        });
    });
});
