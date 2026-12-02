import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

test('metadata sync refreshes marked fields while preserving release history', () => {
  const root = mkdtempSync(join(tmpdir(), 'omx-site-version-'));
  try {
    const site = join(root, 'site');
    mkdirSync(join(site, 'scripts'), { recursive: true });
    mkdirSync(join(site, 'data'));
    const sync = join(site, 'scripts', 'sync-version.mjs');
    copyFileSync(new URL('./sync-version.mjs', import.meta.url), sync);
    const pages = ['index.html', 'docs.html'];
    const pageContent = (version, { prompts, skills, mcpServers }) => [
      '<span data-stat="version">v' + version + '</span>',
      '<span data-stat="prompts">' + prompts + '</span> role prompts',
      '<span data-stat="skills">' + skills + '</span> skills',
      '<span data-stat="mcp-servers">' + mcpServers + '</span> MCP servers',
      '<h2>v0.21.3 release notes</h2>',
      '<p>Removed 32 role prompts, 25 skills, and 6 MCP servers.</p>',
      ''
    ].join('\n');
    const initialCounts = { prompts: 32, skills: 25, mcpServers: 6 };
    for (const page of pages) {
      writeFileSync(join(site, page), pageContent('0.21.3', initialCounts));
    }
    const stats = join(site, 'data', 'stats.json');
    writeFileSync(stats, JSON.stringify({ version: '0.21.3', ...initialCounts }));

    const runSync = (env) => execFileSync(process.execPath, [sync], {
      cwd: site,
      env: { ...process.env, OMX_SOURCE_DIR: '', OMX_SOURCE_PACKAGE_JSON: '', OMX_VERSION: '', ...env }
    });
    const assertMetadata = (version, counts) => {
      for (const page of pages) {
        assert.equal(readFileSync(join(site, page), 'utf8'), pageContent(version, counts), page);
      }
      const saved = JSON.parse(readFileSync(stats, 'utf8'));
      assert.equal(saved.version, version);
      assert.equal(saved.prompts, counts.prompts);
      assert.equal(saved.skills, counts.skills);
      assert.equal(saved.mcpServers, counts.mcpServers);
    };

    runSync({ OMX_VERSION: '0.22.35' });
    assertMetadata('0.22.35', initialCounts);

    const source = join(root, 'source');
    mkdirSync(join(source, 'prompts'), { recursive: true });
    mkdirSync(join(source, 'skills', 'example'), { recursive: true });
    mkdirSync(join(source, 'plugins', 'oh-my-codex'), { recursive: true });
    writeFileSync(join(source, 'package.json'), '{"version":"0.22.36"}');
    writeFileSync(join(source, 'prompts', 'example.md'), '');
    writeFileSync(join(source, 'skills', 'example', 'SKILL.md'), 'description: Example skill\n');
    writeFileSync(join(source, 'plugins', 'oh-my-codex', '.mcp.json'), '{"mcpServers":{"example":{}}}');

    runSync({ OMX_SOURCE_DIR: source });
    assertMetadata('0.22.36', { prompts: 1, skills: 1, mcpServers: 1 });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
