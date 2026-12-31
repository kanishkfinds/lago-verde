import path from 'node:path'
import fs from 'node:fs'
import { build } from 'esbuild'
const license = fs.readFileSync('node_modules/three/LICENSE', 'utf8')
const stradaLicense = fs.readFileSync('src/strada/LICENSE', 'utf8')
async function buildGame(output, offline) {
  const js = await build({
    entryPoints: ['src/main.js'],
    bundle: true,
    plugins: [
      {
        name: 'soundtrack',
        setup(builder) {
          builder.onLoad({ filter: /\.mp3$/ }, (args) => ({
            loader: 'text',
            contents: offline
              ? 'data:audio/mpeg;base64,' + fs.readFileSync(args.path, 'base64')
              : './music/' + encodeURIComponent(path.basename(args.path)),
          }))
        },
      },
    ],
    write: false,
    format: 'iife',
    minify: true,
    legalComments: 'inline',
  })
  fs.writeFileSync(
    output,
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
}
fs.mkdirSync('docs', { recursive: true })
await buildGame('Lago-Verde.html', true)
await buildGame('docs/index.html', false)
fs.writeFileSync('docs/.nojekyll', '')
