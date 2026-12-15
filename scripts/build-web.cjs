const path = require('node:path');
const fs = require('node:fs/promises');
const esbuild = require('esbuild');
const root = path.resolve(__dirname, '..');
const outdir = path.join(root, 'dist');
const options = { absWorkingDir: root, entryPoints: ['web/src/app.jsx'], bundle: true, outdir, entryNames: 'app', format: 'esm', platform: 'browser', target: ['chrome110', 'safari16'], minify: true, define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'info' };
async function prepare() {
  await fs.mkdir(outdir, { recursive: true });
  await Promise.all(['index.html', 'favicon.png', '08e0643e2888a6e101dc2e00817d8e6d.txt'].map(name => fs.copyFile(path.join(root, 'web', name), path.join(outdir, name))));
  await fs.cp(path.join(root, 'miniprogram/assets/originals'), path.join(outdir, 'assets/originals'), { recursive: true });
  await fs.cp(path.join(root, 'web/assets/college-originals'), path.join(outdir, 'assets/college-originals'), { recursive: true });
  await fs.cp(path.join(root, 'web/assets/originals'), path.join(outdir, 'assets/originals'), { recursive: true });
  await fs.cp(path.join(root, 'web/assets/emblems'), path.join(outdir, 'assets/emblems'), { recursive: true });
  await fs.cp(path.join(root, 'web/assets/category-originals'), path.join(outdir, 'assets/category-originals'), { recursive: true });
}
async function build() { await prepare(); await esbuild.build(options); }
if (require.main === module) build().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { prepare, build, options, outdir };
