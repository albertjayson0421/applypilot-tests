// Bundles the widget-lab libraries into widgets/build (git-ignored). Rebuilds only when sources changed.
const esbuild = require('esbuild'); const fs = require('fs'); const path = require('path');
const out = path.join(__dirname, 'build'); const src = path.join(__dirname, 'src');
module.exports = async function build() {
  fs.mkdirSync(out, { recursive: true });
  for (const f of fs.readdirSync(src)) {
    const from = path.join(src, f), to = path.join(out, f.replace(/\.jsx?$/, '.js'));
    if (fs.existsSync(to) && fs.statSync(to).mtimeMs > fs.statSync(from).mtimeMs) continue;
    await esbuild.build({ entryPoints: [from], bundle: true, outfile: to, minify: true, format: 'iife', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'error' });
  }
};
if (require.main === module) module.exports().then(() => console.log('built'));
