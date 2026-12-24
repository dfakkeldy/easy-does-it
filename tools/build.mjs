// Bundles the whole game, fonts and licences into one HTML file that opens without a server or a network.
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { chmod, copyFile, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
const root = new URL('../', import.meta.url), read = p => readFile(new URL(p, root), 'utf8');
const font = async p => 'data:font/woff2;base64,' + (await readFile(new URL('fonts/' + p, root))).toString('base64');
const js = await build({ entryPoints: [fileURLToPath(new URL('src/main.ts', root))], bundle: true, minify: true, format: 'esm', target: 'es2022', write: false, legalComments: 'none' });
let css = await read('src/style.css');
css = css.replace('FONT_HEAD', await font('national-park-normal-200-800.woff2')).replace('FONT_BODY', await font('atkinson-hyperlegible-next-normal-200-800.woff2'));
const notices = await Promise.all([['three.js (MIT)', 'docs/THREE-LICENSE'], ['Just Drive (MIT)', 'docs/JUST-DRIVE-LICENSE'], ['National Park (OFL 1.1)', 'docs/national-park-OFL.txt'], ['Atkinson Hyperlegible Next (OFL 1.1)', 'docs/atkinson-hyperlegible-next-OFL.txt']]
  .map(async ([n, p]) => `== ${n} ==\n${await read(p)}`));
const html = (await read('src/index.html'))
  .replace('<!--LICENCES-->', () => `<!--\n${notices.join('\n').replaceAll('--', '- -')}\n-->`)
  .replace('/*CSS*/', () => css)
  .replace('/*JS*/', () => js.outputFiles[0].text.replaceAll('</script', '<\\/script'));
if (/https?:\/\/(?!www\.w3\.org|openfontlicense|scripts\.sil|github\.com|threejs\.org|jcgt|www\.shadertoy|en\.wikipedia)[a-z]/i.test(js.outputFiles[0].text)) console.log('note: the bundle mentions a web address; the browser checks fail if anything is fetched');
await mkdir(new URL('dist/', root), { recursive: true });
await writeFile(new URL('dist/.new', root), html); await rename(new URL('dist/.new', root), new URL('dist/Easy Does It.html', root));
for (const f of ['Start booth (Mac).command', 'Start booth (Windows).bat', 'READ ME FIRST.txt']) await copyFile(new URL('tools/' + f, root), new URL('dist/' + f, root));
await chmod(new URL('dist/Start booth (Mac).command', root), 0o755);
console.log(`dist/Easy Does It.html  ${(html.length/1e6).toFixed(2)} MB`);
