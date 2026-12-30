/**
 * Builds src-tauri/resources/postcodes.json from the BSD-licensed `zipcodes`
 * npm package (https://github.com/davglass/zipcodes, v8.0.0).
 *
 * Usage:
 *   npm pack zipcodes@8.0.0
 *   tar -xzf zipcodes-8.0.0.tgz -C <some-dir>
 *   node scripts/build-postcodes.mjs <some-dir>/package
 *
 * The generated file is committed so normal builds never need this script.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const pkgDir = process.argv[2];
if (!pkgDir) {
  console.error('Pass the path to the extracted zipcodes package directory.');
  process.exit(1);
}

function loadCodes(file) {
  const code = fs.readFileSync(file, 'utf8');
  const sandbox = { exports: {} };
  vm.runInNewContext(code, sandbox, { filename: file });
  return sandbox.exports.codes || {};
}

const us = loadCodes(path.join(pkgDir, 'lib', 'codes.js'));
const ca = loadCodes(path.join(pkgDir, 'lib', 'codesCanada.js'));

const usRows = Object.values(us)
  .filter((e) => e && /^\d{5}$/.test(e.zip) && e.city && e.state)
  .map((e) => [e.zip, String(e.city).trim(), String(e.state).trim().toUpperCase()])
  .sort((a, b) => a[0].localeCompare(b[0]));

function cleanArea(name) {
  return String(name)
    .replace(/\s*\(.*?\)\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

const caRows = Object.values(ca)
  .filter((e) => e && /^[A-Z]\d[A-Z]$/i.test(e.zip) && e.state)
  .map((e) => [e.zip.toUpperCase(), cleanArea(e.city || ''), String(e.state).trim()])
  .sort((a, b) => a[0].localeCompare(b[0]));

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outFile = path.join(root, 'src-tauri', 'resources', 'postcodes.json');
fs.writeFileSync(outFile, JSON.stringify({ US: usRows, CA: caRows }));
const size = fs.statSync(outFile).size;
console.log(`US ZIPs: ${usRows.length}, Canadian FSAs: ${caRows.length}`);
console.log(`Wrote ${path.relative(root, outFile)} (${(size / 1024).toFixed(0)} KiB)`);

// Keep the upstream BSD licence next to the data.
const license = fs.readFileSync(path.join(pkgDir, 'LICENSE'), 'utf8');
const banner = `postcodes.json is derived from the "zipcodes" npm package v8.0.0\nhttps://github.com/davglass/zipcodes\nFields kept: US ZIP code -> city, state abbreviation; Canadian FSA -> area name, province.\n\n`;
fs.writeFileSync(path.join(root, 'src-tauri', 'resources', 'POSTCODES_LICENSE.txt'), banner + license);
console.log('Wrote src-tauri/resources/POSTCODES_LICENSE.txt');
