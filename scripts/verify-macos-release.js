#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { getBuildTargets } = require('../check_and_build_entrypoints');

function run(command, args) {
  const result = spawnSync(command, args, { encoding: 'utf8' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} ${args.join(' ')} failed: ${result.stderr || result.stdout}`);
  return `${result.stdout || ''}${result.stderr || ''}`;
}

function requireFile(file) {
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) throw new Error(`Missing release file: ${file}`);
}

function appAt(directory) {
  const apps = fs.readdirSync(directory).filter(name => name.endsWith('.app'));
  if (apps.length !== 1) throw new Error(`Expected one app bundle in ${directory}, found ${apps.length}`);
  return path.join(directory, apps[0]);
}

function assertArchitecture(binary, architecture) {
  const output = run('lipo', ['-archs', binary]).trim().split(/\s+/);
  const expected = architecture === 'x64' ? 'x86_64' : architecture;
  if (!output.includes(expected)) throw new Error(`${binary} is missing ${expected}; found ${output.join(', ')}`);
}

function verifySignature(file, teamId, deep = false) {
  run('codesign', ['--verify', ...(deep ? ['--deep', '--strict'] : []), '--verbose=2', file]);
  const details = run('codesign', ['-dv', '--verbose=4', file]);
  if (!details.includes('Authority=Developer ID Application:')) throw new Error(`${file} is not signed with a Developer ID Application certificate`);
  if (!details.split(/\r?\n/).includes(`TeamIdentifier=${teamId}`)) throw new Error(`${file} has an unexpected signing team`);
}

function verifyApp(app, architecture, teamId, projectRoot) {
  verifySignature(app, teamId, true);
  run('spctl', ['--assess', '--type', 'execute', '--verbose=4', app]);
  run('xcrun', ['stapler', 'validate', app]);

  const executable = path.join(app, 'Contents', 'MacOS', 'Silhouette Card Maker');
  if (!fs.existsSync(executable)) throw new Error(`Missing application executable: ${executable}`);
  assertArchitecture(executable, architecture);

  const binDirectory = path.join(app, 'Contents', 'Resources', 'bin');
  const expectedWorkers = getBuildTargets(projectRoot, 'darwin').map(file => path.basename(file, '.py'));
  for (const worker of expectedWorkers) {
    const binary = path.join(binDirectory, worker);
    requireFile(binary);
    verifySignature(binary, teamId);
    assertArchitecture(binary, architecture);
  }
}

function verifyMacRelease({ directory, version, architecture, teamId, projectRoot = path.resolve(__dirname, '..') }) {
  if (!['x64', 'arm64'].includes(architecture)) throw new Error(`Unsupported macOS architecture: ${architecture}`);
  if (!teamId) throw new Error('APPLE_TEAM_ID is required for macOS release verification');
  const stem = `Silhouette-Card-Maker-${version}-mac-${architecture}`;
  const dmg = path.join(directory, `${stem}.dmg`);
  const zip = path.join(directory, `${stem}.zip`);
  requireFile(dmg);
  requireFile(zip);
  run('hdiutil', ['verify', dmg]);
  verifySignature(dmg, teamId);
  run('xcrun', ['stapler', 'validate', dmg]);

  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scm-macos-release-'));
  const mount = path.join(temp, 'mount');
  const extracted = path.join(temp, 'zip');
  fs.mkdirSync(mount);
  fs.mkdirSync(extracted);
  try {
    run('hdiutil', ['attach', dmg, '-readonly', '-nobrowse', '-mountpoint', mount]);
    const shortcut = path.join(mount, 'Applications');
    if (!fs.lstatSync(shortcut).isSymbolicLink() || fs.readlinkSync(shortcut) !== '/Applications') {
      throw new Error('DMG must contain an Applications shortcut to /Applications');
    }
    verifyApp(appAt(mount), architecture, teamId, projectRoot);
    run('hdiutil', ['detach', mount]);
    run('ditto', ['-x', '-k', zip, extracted]);
    verifyApp(appAt(extracted), architecture, teamId, projectRoot);
  } finally {
    try { run('hdiutil', ['detach', mount]); } catch {}
    fs.rmSync(temp, { recursive: true, force: true });
  }
  return { version, architecture, artifacts: [path.basename(dmg), path.basename(zip)] };
}

if (require.main === module) {
  try {
    const [directory, version, architecture] = process.argv.slice(2);
    if (!directory || !version || !architecture) throw new Error('Usage: node scripts/verify-macos-release.js <directory> <version> <x64|arm64>');
    console.log(JSON.stringify(verifyMacRelease({
      directory: path.resolve(directory), version, architecture,
      teamId: process.env.APPLE_TEAM_ID,
    })));
  } catch (error) {
    console.error(`macOS release verification failed: ${error.message}`);
    process.exitCode = 1;
  }
}

module.exports = { assertArchitecture, verifyMacRelease };
