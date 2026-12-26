import { build } from 'esbuild'; import fs from 'node:fs';
fs.rmSync('dist', { recursive: true, force: true }); fs.cpSync('public', 'dist', { recursive: true }); fs.mkdirSync('dist/fonts', { recursive: true });
for (const s of ['latin', 'cyrillic']) { for (const w of [500, 700, 900]) fs.copyFileSync(`node_modules/@fontsource/rubik/files/rubik-${s}-${w}-normal.woff2`, `dist/fonts/rubik-${s}-${w}.woff2`); fs.copyFileSync(`node_modules/@fontsource/dela-gothic-one/files/dela-gothic-one-${s}-400-normal.woff2`, `dist/fonts/dela-${s}.woff2`); }
await build({ entryPoints: ['src/main.js'], bundle: true, minify: !process.argv.includes('--dev'), format: 'esm', target: ['es2020', 'safari15'], define: { __FX__: String(fs.existsSync('src/fx.js')), __SND__: JSON.stringify(['menu', 'game'].filter(k => fs.existsSync(`public/snd/${k}.m4a`))) }, outfile: 'dist/app.js', logLevel: 'warning' });
await build({ entryPoints: ['src/style.css'], bundle: true, minify: true, target: ['safari15', 'chrome90'], external: ['*.woff2', '/ico*', '/ui/*', '/fx/*', '/emo/*', '/bg/*'], outfile: 'dist/style.css', logLevel: 'warning' });
const v = Date.now().toString(36); for (const f of ['index.html', 'sw.js', 'style.css']) fs.writeFileSync('dist/' + f, fs.readFileSync('dist/' + f, 'utf8').replaceAll('%V%', v));
console.log('build', (fs.statSync('dist/app.js').size / 1024 | 0) + ' KB');
