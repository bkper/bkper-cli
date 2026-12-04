import { expect } from '../helpers/test-setup.js';
import {
    updateBkperYaml,
    updateEventHandlers,
    updatePackageMetadata,
} from '../../../src/commands/apps/init.js';
import fs from 'fs';
import path from 'path';
import os from 'os';

describe('app init helpers', function () {
    describe('updateBkperYaml', function () {
        let tempDir: string;

        beforeEach(function () {
            tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bkper-init-test-'));
        });

        afterEach(function () {
            fs.rmSync(tempDir, { recursive: true, force: true });
        });

        it('should change only the app name, keeping comments, quoting and indentation', function () {
            const template = [
                '# Bkper App Configuration',
                '# Full reference: https://example.com/bkper-reference.yaml',
                '',
                'id: my-app',
                'name: My App',
                'description: A Bkper app that does something useful',
                '',
                'menuUrl: https://my-app.bkper.app?bookId=${book.id}',
                'webhookUrlDev: https://my-app-preview.bkper.app/events',
                'events:',
                '    - TRANSACTION_CHECKED',
                '',
                'deployment:',
                '    server: server/src/index.ts',
                '    services: []',
                '    compatibility_date: "2026-01-28"',
                '',
            ].join('\n');
            fs.writeFileSync(path.join(tempDir, 'bkper.yaml'), template);

            updateBkperYaml(tempDir, 'inventory-bot');

            expect(fs.readFileSync(path.join(tempDir, 'bkper.yaml'), 'utf8')).to.equal(
                template
                    .replace('name: My App', 'name: Inventory Bot')
                    .replace(/my-app/g, 'inventory-bot')
            );
        });
    });

    describe('updatePackageMetadata', function () {
        let tempDir: string;

        beforeEach(function () {
            tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bkper-init-test-'));
        });

        afterEach(function () {
            fs.rmSync(tempDir, { recursive: true, force: true });
        });

        it('should update the root package name in package and lock files', function () {
            fs.writeFileSync(
                path.join(tempDir, 'package.json'),
                JSON.stringify({ name: 'my-bkper-app', private: true }, null, 2) + '\n'
            );
            fs.writeFileSync(
                path.join(tempDir, 'package-lock.json'),
                JSON.stringify(
                    {
                        name: 'my-bkper-app',
                        lockfileVersion: 3,
                        packages: {
                            '': { name: 'my-bkper-app' },
                            client: { name: 'my-bkper-app-client' },
                        },
                    },
                    null,
                    2
                ) + '\n'
            );

            updatePackageMetadata(tempDir, 'inventory-bot');

            const packageJson = JSON.parse(
                fs.readFileSync(path.join(tempDir, 'package.json'), 'utf8')
            );
            const packageLock = JSON.parse(
                fs.readFileSync(path.join(tempDir, 'package-lock.json'), 'utf8')
            );
            expect(packageJson.name).to.equal('inventory-bot');
            expect(packageLock.name).to.equal('inventory-bot');
            expect(packageLock.packages[''].name).to.equal('inventory-bot');
            expect(packageLock.packages.client.name).to.equal('my-bkper-app-client');
        });

        it('should keep each file indentation', function () {
            fs.writeFileSync(
                path.join(tempDir, 'package.json'),
                JSON.stringify({ name: 'my-bkper-app', private: true }, null, 4) + '\n'
            );
            fs.writeFileSync(
                path.join(tempDir, 'package-lock.json'),
                JSON.stringify({ name: 'my-bkper-app', packages: { '': { name: 'my-bkper-app' } } }, null, 2) +
                    '\n'
            );

            updatePackageMetadata(tempDir, 'inventory-bot');

            expect(fs.readFileSync(path.join(tempDir, 'package.json'), 'utf8')).to.equal(
                JSON.stringify({ name: 'inventory-bot', private: true }, null, 4) + '\n'
            );
            expect(fs.readFileSync(path.join(tempDir, 'package-lock.json'), 'utf8')).to.equal(
                JSON.stringify({ name: 'inventory-bot', packages: { '': { name: 'inventory-bot' } } }, null, 2) +
                    '\n'
            );
        });
    });

    describe('updateEventHandlers', function () {
        let tempDir: string;

        beforeEach(function () {
            tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bkper-init-test-'));
        });

        afterEach(function () {
            fs.rmSync(tempDir, { recursive: true, force: true });
        });

        it('should replace single-quoted my-app in event handlers', function () {
            const eventsDir = path.join(tempDir, 'server/src/handlers');
            fs.mkdirSync(eventsDir, { recursive: true });
            const handlerPath = path.join(eventsDir, 'transaction-checked.ts');
            fs.writeFileSync(
                handlerPath,
                "if (agentId === 'my-app') { return { result: false }; }",
                'utf8'
            );

            updateEventHandlers(tempDir, 'portfolio-bot');

            const content = fs.readFileSync(handlerPath, 'utf8');
            expect(content).to.equal("if (agentId === 'portfolio-bot') { return { result: false }; }");
        });

        it('should replace double-quoted my-app in event handlers', function () {
            const eventsDir = path.join(tempDir, 'server/src');
            fs.mkdirSync(eventsDir, { recursive: true });
            const handlerPath = path.join(eventsDir, 'handler.ts');
            fs.writeFileSync(
                handlerPath,
                'if (agentId === "my-app") { return { result: false }; }',
                'utf8'
            );

            updateEventHandlers(tempDir, 'tax-bot');

            const content = fs.readFileSync(handlerPath, 'utf8');
            expect(content).to.equal('if (agentId === "tax-bot") { return { result: false }; }');
        });

        it('should skip files without my-app placeholder', function () {
            const eventsDir = path.join(tempDir, 'server/src');
            fs.mkdirSync(eventsDir, { recursive: true });
            const handlerPath = path.join(eventsDir, 'handler.ts');
            const original = 'if (agentId === "other-app") { return { result: false }; }';
            fs.writeFileSync(handlerPath, original, 'utf8');

            updateEventHandlers(tempDir, 'tax-bot');

            const content = fs.readFileSync(handlerPath, 'utf8');
            expect(content).to.equal(original);
        });

        it('should do nothing when server source directory does not exist', function () {
            expect(() => updateEventHandlers(tempDir, 'any-app')).to.not.throw();
        });
    });
});
