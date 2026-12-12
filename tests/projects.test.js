const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {contextForPath, declaredRootPackages} = require('../out/projects');
const {verifyToolchain} = require('../out/toolchain');

test('nearest nested project, standalone source, and package manifest', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vix extension space '));
  try {
    fs.writeFileSync(path.join(root, 'vix.toml'), 'format = 1\n');
    const nested = path.join(root, 'nested'); fs.mkdirSync(nested);
    fs.writeFileSync(path.join(nested, 'vix.toml'), 'format = 1\n');
    fs.writeFileSync(path.join(nested, 'vix.package.toml'), 'format = 1\n');
    const src = path.join(nested, 'main.cpp'); fs.writeFileSync(src, 'int main() {}\n');
    assert.deepEqual(contextForPath(src, root), {kind:'project', root:nested, packageManifest:true});
    const solo = path.join(root, 'solo'); fs.mkdirSync(solo);
    const file = path.join(solo, 'main.cpp'); fs.writeFileSync(file, 'int main() {}\n');
    assert.equal(contextForPath(file, root).root, root);
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'vix standalone '));
    try {
      const standalone = path.join(outside, 'hello.cpp'); fs.writeFileSync(standalone, 'int main() {}\n');
      assert.deepEqual(contextForPath(standalone, outside), {kind:'source', root:outside, source:standalone, packageManifest:false});
      assert.deepEqual(contextForPath(standalone), {kind:'source', root:outside, source:standalone, packageManifest:false});
    } finally { fs.rmSync(outside, {recursive:true, force:true}); }
  } finally { fs.rmSync(root, {recursive:true, force:true}); }
});

test('remove choices are declared roots, not target uses or package cache', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vix manifest '));
  try {
    const manifest = path.join(root, 'vix.toml');
    fs.writeFileSync(manifest, 'format = 1\n[[packages]]\nalias = "math"\nsource = "registry"\nregistry = "private"\npublisher = "acme"\nname = "math"\n[[packages]]\nalias = \'lib\'\nsource = \'git\'\nrepository = \'https://example.invalid/a.git\'\n[[targets.package-uses]]\npackage = "math"\n');
    assert.deepEqual(declaredRootPackages(manifest), [
      {label:'acme/math (math)', argument:'acme/math', registry:'private'},
      {label:'https://example.invalid/a.git (lib)', argument:'https://example.invalid/a.git'}
    ]);
  } finally { fs.rmSync(root, {recursive:true, force:true}); }
});

test('toolchain verification uses an executable path with spaces and no shell', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vix executable '));
  try {
    const executable = path.join(root, 'vix cli');
    fs.writeFileSync(executable, '#!/bin/sh\nprintf "vix 3.0.0-dev.test\\n"\n');
    fs.chmodSync(executable, 0o755);
    assert.equal(await verifyToolchain(executable), 'vix 3.0.0-dev.test');
    await assert.rejects(() => verifyToolchain(path.join(root, 'missing')));
  } finally { fs.rmSync(root, {recursive:true, force:true}); }
});
