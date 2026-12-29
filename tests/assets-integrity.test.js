import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifestPath = path.join(root, 'src/assets/manifest.json');

function collectEntries(manifest) {
    const entries = [];
    for (const group of ['brand', 'environment', 'characters', 'plants', 'ui']) {
        for (const [key, item] of Object.entries(manifest[group] || {})) {
            entries.push({ group, key, ...item });
        }
    }
    return entries;
}

test('asset manifest lists unique, existing, valid SVG assets', () => {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    assert.equal(manifest.schemaVersion, 1);
    assert.equal(manifest.gameId, 'thc-rpg');

    const entries = collectEntries(manifest);
    assert.ok(entries.length >= 12, `expected at least 12 manifest assets, got ${entries.length}`);

    const seenPaths = new Set();
    for (const entry of entries) {
        assert.ok(entry.path.startsWith('./src/assets/'), `asset path must be relative under ./src/assets/: ${entry.path}`);
        assert.ok(!seenPaths.has(entry.path), `duplicate asset path in manifest: ${entry.path}`);
        seenPaths.add(entry.path);

        const absolute = path.join(root, entry.path.slice(2));
        assert.ok(fs.existsSync(absolute), `missing asset file: ${entry.path}`);

        const content = fs.readFileSync(absolute, 'utf8');
        assert.ok(content.length > 200, `asset unexpectedly small: ${entry.path}`);
        assert.match(content, /^<svg\b[^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"/, `invalid SVG root in ${entry.path}`);
        assert.match(content, /<\/svg>\s*$/, `unclosed SVG in ${entry.path}`);
        if (entry.group !== 'ui') {
            assert.match(content, /viewBox="[^"]+"/, `missing viewBox in ${entry.path}`);
        }
    }
});

test('all icon symbol references exist in src/assets/ui/icons.svg', () => {
    const sprite = fs.readFileSync(path.join(root, 'src/assets/ui/icons.svg'), 'utf8');
    const defined = new Set([...sprite.matchAll(/<symbol\s+id="([^"]+)"/g)].map(match => match[1]));
    assert.ok(defined.size >= 25, `expected rich icon sprite, found ${defined.size} symbols`);

    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    for (const match of html.matchAll(/<use\s+href="#([^"]+)"/g)) {
        assert.ok(defined.has(match[1]), `index.html references missing icon symbol #${match[1]}`);
    }

    const mainJs = fs.readFileSync(path.join(root, 'src/main.js'), 'utf8');
    for (const match of mainJs.matchAll(/(?:createIcon|iconMarkup)\('([a-z-]+)'/g)) {
        assert.ok(defined.has(`icon-${match[1]}`), `src/main.js references missing icon #icon-${match[1]}`);
    }

    const journalJs = fs.readFileSync(path.join(root, 'src/grow-journal-ui.js'), 'utf8');
    for (const match of journalJs.matchAll(/(?:createIcon|makeIconButton\([^,]+,\s*)'([a-z-]+)'/g)) {
        assert.ok(defined.has(`icon-${match[1]}`), `src/grow-journal-ui.js references missing icon #icon-${match[1]}`);
    }
});

test('index.html uses relative favicon and emblem assets that exist', () => {
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    assert.match(html, /<link\s+rel="icon"\s+type="image\/svg\+xml"\s+href="\.\/src\/assets\/brand\/favicon\.svg"/);
    assert.match(html, /src="\.\/src\/assets\/brand\/thc-rpg-emblem\.svg"/);
    assert.ok(fs.existsSync(path.join(root, 'src/assets/brand/favicon.svg')));
    assert.ok(fs.existsSync(path.join(root, 'src/assets/brand/thc-rpg-emblem.svg')));
});
