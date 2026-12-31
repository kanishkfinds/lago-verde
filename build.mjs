import fs from 'node:fs'
import { build } from 'esbuild'
const license = fs.readFileSync('node_modules/three/LICENSE', 'utf8')
const stradaLicense = fs.readFileSync('src/strada/LICENSE', 'utf8')
const js = await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  loader: { '.mp3': 'dataurl' },
  write: false,
  format: 'iife',
  minify: true,
  legalComments: 'inline',
})
fs.writeFileSync(
  'Lago-Verde.html',
  fs
    .readFileSync('index.html', 'utf8')
    .replace(
      /<script type="module".*?<\/script>/,
      () =>
        '<!-- ' +
        license +
        '\nStrada audio · https://github.com/Leonxlnx/Strada\n' +
        stradaLicense +
        ' -->\n<script>' +
        js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script') +
        '</script>',
    ),
)

fs.mkdirSync('docs', { recursive: true })
fs.copyFileSync('Lago-Verde.html', 'docs/index.html')
fs.writeFileSync('docs/.nojekyll', '')
