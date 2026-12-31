// Writes PPT files to try in PowerPoint to test-output/ppt/ (run: make test-ppts):
// sample exports, and the PPT milestone's font tests.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { buildFontTestFiles } from '../src'
import { buildSample, SAMPLES } from './export-samples'

const root = fileURLToPath(new URL('../../../', import.meta.url))
const font = readFileSync(
  `${root}apps/web/public/fonts/noto-sans-kannada/NotoSansKannada-Regular.ttf`,
)
const outDir = `${root}test-output/ppt/`
mkdirSync(outDir, { recursive: true })

for (const file of buildFontTestFiles(new Uint8Array(font))) {
  writeFileSync(outDir + file.fileName, file.bytes)
  console.log(`${file.fileName}  ${(file.bytes.length / 1024).toFixed(0)} KB  ${file.label}`)
}
for (const sample of SAMPLES) {
  const bytes = buildSample(sample)
  writeFileSync(outDir + sample.fileName, bytes)
  console.log(`${sample.fileName}  ${(bytes.length / 1024).toFixed(0)} KB`)
}
console.log(`\nWritten to ${outDir}`)
