import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import YAML from 'yaml';
import { expect } from '../helpers/test-setup.js';

interface SkillMarkdown {
    frontmatter: Record<string, unknown>;
    body: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseSkillMarkdown(content: string): SkillMarkdown {
    const match = content.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
    if (!match) {
        throw new Error('Skill markdown is missing frontmatter');
    }

    const frontmatter: unknown = YAML.parse(match[1]);
    if (!isRecord(frontmatter)) {
        throw new Error('Skill frontmatter is not an object');
    }

    return {
        frontmatter,
        body: match[2],
    };
}

async function readMarkdownFilesRecursively(
    dir: string,
    relativeDir = ''
): Promise<string[]> {
    const entries = await readdir(dir, {withFileTypes: true});
    const files: string[] = [];

    for (const entry of entries) {
        const relativePath = path
            .join(relativeDir, entry.name)
            .replace(/\\/g, '/');
        const fullPath = path.join(dir, entry.name);

        if (entry.isDirectory()) {
            files.push(
                ...(await readMarkdownFilesRecursively(fullPath, relativePath))
            );
            continue;
        }

        if (entry.isFile() && entry.name.endsWith('.md')) {
            files.push(relativePath);
        }
    }

    return files.sort();
}

function getReferenceLinks(content: string): string[] {
    return Array.from(content.matchAll(/references\/([A-Za-z0-9-\/]+\.md)/g)).map(
        match => match[1]
    );
}

function getRoutingLines(content: string): Map<string, string> {
    return new Map(
        Array.from(
            content.matchAll(/^- `(?:references\/)?([A-Za-z0-9-/]+\.md)` — (.+)$/gm),
            match => [match[1], match[2]] as const
        )
    );
}

function getIndexedReferencePaths(content: string): string[] {
    return Array.from(content.matchAll(/`([A-Za-z0-9-/]+\.md)`/g))
        .map(match => match[1])
        .sort();
}

describe('external agent skill', function () {
    const skillDir = path.resolve('skill');
    const skillPath = path.join(skillDir, 'SKILL.md');
    const referencesDir = path.join(skillDir, 'references');
    const referencesIndexPath = path.join(referencesDir, 'index.md');

    async function readSkill(): Promise<SkillMarkdown> {
        return parseSkillMarkdown(await readFile(skillPath, 'utf8'));
    }

    it('should keep the maintained SKILL.md valid', async function () {
        const skill = await readSkill();

        expect(skill.frontmatter.name).to.equal('bkper-cli');
        expect(skill.frontmatter.description).to.be.a('string').and.not.equal('');
        expect(String(skill.frontmatter.description).length).to.be.lessThanOrEqual(1024);
        expect(skill.frontmatter['disable-model-invocation']).not.to.equal(true);
        expect(skill.body.trim().length).to.be.greaterThan(0);
    });

    it('should index task references without duplicating core concepts required reading', async function () {
        const indexContent = await readFile(referencesIndexPath, 'utf8');
        const indexedDocs = [...new Set(getIndexedReferencePaths(indexContent))].sort();
        // Core concepts is linked directly by the built-in system prompt and external skill.
        const referenceDocs = (await readMarkdownFilesRecursively(referencesDir)).filter(
            doc => doc !== 'index.md' && doc !== 'core/core-concepts.md'
        );

        expect(referenceDocs.every(doc => doc.includes('/'))).to.equal(true);
        expect(indexedDocs).to.deep.equal(referenceDocs);
    });

    it('should route directly to end reference docs without requiring an index hop', async function () {
        const content = await readFile(skillPath, 'utf8');
        const referenceDocs = (await readMarkdownFilesRecursively(referencesDir)).filter(
            doc => doc !== 'index.md'
        );
        const linkedDocs = new Set(getReferenceLinks(content));

        expect(linkedDocs.has('index.md')).to.equal(false);
        for (const doc of referenceDocs) {
            expect(linkedDocs.has(doc), `${doc} should be linked from SKILL.md`).to.equal(true);
        }
    });

    it('should route each indexed doc in SKILL.md with the same words as the index', async function () {
        const indexLines = getRoutingLines(await readFile(referencesIndexPath, 'utf8'));
        const skillLines = getRoutingLines(await readFile(skillPath, 'utf8'));

        expect(indexLines.size).to.be.greaterThan(0);
        for (const [doc, description] of indexLines) {
            expect(skillLines.get(doc), doc).to.equal(description);
        }
    });

    it('should not create broken reference links in SKILL.md', async function () {
        const content = await readFile(skillPath, 'utf8');
        const copiedDocs = new Set(await readMarkdownFilesRecursively(referencesDir));
        const linkedDocs = getReferenceLinks(content);

        expect(linkedDocs.length).to.be.greaterThan(0);
        expect(linkedDocs.every(doc => copiedDocs.has(doc))).to.equal(true);
    });
});
