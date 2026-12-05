import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { expect } from '../../helpers/test-setup.js';
import { extractTemplateArchive } from '../../../../src/commands/apps/init.js';

const ARCHIVE_PREFIX = 'bkper-app-template-main/';

function git(cwd: string, ...args: string[]): Buffer {
    return execFileSync('git', args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
}

// GitHub serves branch tarballs from `git archive`, which adds a pax global header with the commit id.
function createTemplateArchive(repoDir: string): Uint8Array {
    fs.mkdirSync(path.join(repoDir, 'client/src'), { recursive: true });
    fs.mkdirSync(path.join(repoDir, 'scripts'), { recursive: true });
    fs.writeFileSync(path.join(repoDir, 'package.json'), '{"name":"template"}\n');
    fs.writeFileSync(path.join(repoDir, '.gitignore'), 'node_modules\n');
    fs.writeFileSync(path.join(repoDir, 'client/src/main.ts'), 'export {};\n');
    fs.writeFileSync(path.join(repoDir, 'scripts/check.sh'), '#!/bin/sh\necho ok\n');
    fs.chmodSync(path.join(repoDir, 'scripts/check.sh'), 0o755);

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

function streamOf(bytes: Uint8Array, chunkSize = 1024): ReadableStream<Uint8Array> {
    let offset = 0;
    return new ReadableStream<Uint8Array>({
        pull(controller) {
            if (offset >= bytes.length) {
                controller.close();
                return;
            }
            controller.enqueue(bytes.slice(offset, offset + chunkSize));
            offset += chunkSize;
        },
    });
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
        await extractTemplateArchive(streamOf(archive), targetDir);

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
        await extractTemplateArchive(streamOf(archive), targetDir);

        const mode = fs.statSync(path.join(targetDir, 'scripts/check.sh')).mode;
        expect(mode & 0o111).to.not.equal(0);
        expect(fs.statSync(path.join(targetDir, 'package.json')).mode & 0o111).to.equal(0);
    });

    it('keeps files already in the target folder', async function () {
        fs.writeFileSync(path.join(targetDir, '.gitignore'), 'mine\n');

        await extractTemplateArchive(streamOf(archive), targetDir);

        expect(fs.readFileSync(path.join(targetDir, '.gitignore'), 'utf8')).to.equal('mine\n');
        expect(fs.existsSync(path.join(targetDir, 'package.json'))).to.equal(true);
    });

    it('rejects a body that is not a gzip tarball', async function () {
        const notATarball = new TextEncoder().encode('<html>Not Found</html>');

        let error: unknown;
        try {
            await extractTemplateArchive(streamOf(notATarball), targetDir);
        } catch (err) {
            error = err;
        }

        expect(error).to.be.instanceOf(Error);
    });
});
