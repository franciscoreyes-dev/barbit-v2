import { mkdir, writeFile } from 'node:fs/promises'
import { log } from 'node:console'
import { build } from 'vite'

// Vite's library mode embeds imported images and fonts for offline review.
const result = await build({
  define: {
    'import.meta.env.VITE_DEMO_MODE': '"true"',
    'process.env.NODE_ENV': '"production"',
  },
  build: {
    write: false,
    lib: { entry: 'src/views/public/shop/review.tsx', name: 'ShopReview', formats: ['iife'] },
  },
})
const files = [result].flat().flatMap(bundle => bundle.output)
const script = files.find(item => item.type === 'chunk').code
const styles = files.find(item => item.fileName.endsWith('.css')).source
await mkdir('../.local', { recursive: true })
for (const [file, design] of [['Barbit', 'Studio'], ['Studio', 'Dotted'], ['Cobalt', 'Cobalt']]) {
  await writeFile(`../.local/${file}.html`, `<!doctype html>
<html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Barbit · Officina Barber</title><style>${styles}</style></head>
<body data-initial-design="${design}"><div id="root"></div><script>${script.replaceAll('</script', '<\\/script')}</script></body></html>`)
}
log('Open .local/Cobalt.html for Cobalt, .local/Studio.html for the Studio variations or .local/Barbit.html for the original designs.')
