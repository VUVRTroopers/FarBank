// Loads three.js from a public CDN, trying the next one if a CDN is unreachable.
// Every module that draws imports THREE from here.

const VERSION = '0.180.0';
const SOURCES = [
  `https://cdn.jsdelivr.net/npm/three@${VERSION}/build/three.module.min.js`,
  `https://unpkg.com/three@${VERSION}/build/three.module.min.js`,
];

let THREE = null, lastError = null;
for (const url of SOURCES) {
  try { THREE = await import(url); break; } catch (err) { lastError = err; }
}
if (!THREE) throw new Error(`Could not load three.js (${lastError && lastError.message})`);

export default THREE;
