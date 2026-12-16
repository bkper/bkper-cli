import { execFileSync } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { expect } from '../../helpers/test-setup.js';
import {
    downloadTemplate,
    extractTemplateArchive,
    validateAppName,
} from '../../../../src/commands/apps/init.js';

const ARCHIVE_PREFIX = 'bkper-app-template-main/';

function git(cwd: string, ...args: string[]): Buffer {
    return execFileSync('git', args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
}

// GitHub serves branch tarballs from `git archive`, which adds a pax global header with the commit id.
function createTemplateArchive(
    repoDir: string,
    extraFiles: Record<string, Uint8Array> = {}
): Uint8Array {
    fs.mkdirSync(path.join(repoDir, 'client/src'), { recursive: true });
    fs.mkdirSync(path.join(repoDir, 'scripts'), { recursive: true });
    fs.writeFileSync(path.join(repoDir, 'package.json'), '{"name":"template"}\n');
    fs.writeFileSync(path.join(repoDir, '.gitignore'), 'node_modules\n');
    fs.writeFileSync(path.join(repoDir, 'client/src/main.ts'), 'export {};\n');
    fs.writeFileSync(path.join(repoDir, 'scripts/check.sh'), '#!/bin/sh\necho ok\n');
    fs.chmodSync(path.join(repoDir, 'scripts/check.sh'), 0o755);
    for (const [file, contents] of Object.entries(extraFiles)) {
        fs.writeFileSync(path.join(repoDir, file), contents);
    }

    git(repoDir, 'init', '-q');
    git(repoDir, 'add', '-A');
    git(
        repoDir,
        '-c',
        'user.name=Test',
        '-c',
        'user.email=test@example.com',
        'commit',
        '-q',
        '-m',
        'template'
    );
    return git(repoDir, 'archive', '--format=tar.gz', `--prefix=${ARCHIVE_PREFIX}`, 'HEAD');
}

// Holds the gzip trailer back for a moment, recording which files were written before the download ended.
function slowEndingResponse(
    bytes: Uint8Array,
    targetDir: string
): { response: Response; filesBeforeEnd: () => string[] | undefined } {
    const trailerStart = bytes.length - 8;
    let filesBeforeEnd: string[] | undefined;
    let sentBody = false;
    const body = new ReadableStream<Uint8Array>({
        async pull(controller) {
            if (!sentBody) {
                sentBody = true;
                controller.enqueue(bytes.slice(0, trailerStart));
                return;
            }
            await new Promise(resolve => setTimeout(resolve, 200));
            filesBeforeEnd = fs.existsSync(targetDir) ? fs.readdirSync(targetDir) : [];
            controller.enqueue(bytes.slice(trailerStart));
            controller.close();
        },
    });
    return { response: new Response(body), filesBeforeEnd: () => filesBeforeEnd };
}

function listTree(dir: string, base = dir): string[] {
    return fs
        .readdirSync(dir, { withFileTypes: true })
        .flatMap(entry => {
            const fullPath = path.join(dir, entry.name);
            const relativePath = path.relative(base, fullPath);
            return entry.isDirectory()
                ? [`${relativePath}/`, ...listTree(fullPath, base)]
                : [relativePath];
        })
        .sort();
}

describe('apps init template extraction', function () {
    let workDir: string;
    let archive: Uint8Array;
    let targetDir: string;

    beforeEach(function () {
        workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bkper-init-'));
        const repoDir = path.join(workDir, 'template');
        fs.mkdirSync(repoDir);
        archive = createTemplateArchive(repoDir);
        targetDir = path.join(workDir, 'my-app');
        fs.mkdirSync(targetDir);
    });

    afterEach(function () {
        fs.rmSync(workDir, { recursive: true, force: true });
    });

    it('extracts the template without its top-level folder', async function () {
        await extractTemplateArchive(archive, targetDir);

        expect(listTree(targetDir)).to.deep.equal([
            '.gitignore',
            'client/',
            'client/src/',
            'client/src/main.ts',
            'package.json',
            'scripts/',
            'scripts/check.sh',
        ]);
        expect(fs.readFileSync(path.join(targetDir, 'client/src/main.ts'), 'utf8')).to.equal(
            'export {};\n'
        );
    });

    it('keeps executable file modes', async function () {
        await extractTemplateArchive(archive, targetDir);

        const mode = fs.statSync(path.join(targetDir, 'scripts/check.sh')).mode;
        expect(mode & 0o111).to.not.equal(0);
        expect(fs.statSync(path.join(targetDir, 'package.json')).mode & 0o111).to.equal(0);
    });

    it('keeps files already in the target folder', async function () {
        fs.writeFileSync(path.join(targetDir, '.gitignore'), 'mine\n');

        await extractTemplateArchive(archive, targetDir);

        expect(fs.readFileSync(path.join(targetDir, '.gitignore'), 'utf8')).to.equal('mine\n');
        expect(fs.existsSync(path.join(targetDir, 'package.json'))).to.equal(true);
    });

    it('rejects a body that is not a gzip tarball', async function () {
        const notATarball = new TextEncoder().encode('<html>Not Found</html>');

        let error: unknown;
        try {
            await extractTemplateArchive(notATarball, targetDir);
        } catch (err) {
            error = err;
        }

        expect(error).to.be.instanceOf(Error);
    });

    it('reads the whole template download before extracting it', async function () {
        const repoDir = path.join(workDir, 'large-template');
        fs.mkdirSync(repoDir);
        // An archive this small would only be decompressed at its end, like a buffered download.
        const largeArchive = createTemplateArchive(repoDir, {
            'logo.png': crypto.randomBytes(64 * 1024),
        });
        const downloadDir = path.join(workDir, 'downloaded-app');
        const { response, filesBeforeEnd } = slowEndingResponse(largeArchive, downloadDir);

        await downloadTemplate(downloadDir, async () => response);

        expect(filesBeforeEnd()).to.deep.equal([]);
        expect(fs.existsSync(path.join(downloadDir, 'package.json'))).to.equal(true);
    });
});

describe('apps init app id validation', function () {
    it('accepts ids Bkper registers', function () {
        for (const id of ['my-app', 'abc', 'tax-bot-2', 'a'.repeat(40)]) {
            expect(validateAppName(id).valid, id).to.equal(true);
        }
    });

    it('rejects ids Bkper refuses when the app is first synced', function () {
        for (const id of [
            'ab',
            'a'.repeat(41),
            '1app',
            'My-App',
            'my_app',
            'my--app',
            'my-app-',
            'my-app-dev',
            'my-app-preview',
        ]) {
            expect(validateAppName(id).valid, id).to.equal(false);
        }
    });
});
