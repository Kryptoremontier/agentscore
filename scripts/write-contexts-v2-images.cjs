/**
 * Etap 14l — the first half of `npm run contexts-v2`: the four images of docs/contexts-v2/ become
 * src/lib/contexts-v2-images.ts, each as the `data:image/jpeg;base64,` address its document carries.
 * Reads files and writes one file: no network, nothing pinned, nothing sent.
 */
const { readFileSync, writeFileSync } = require('fs')
const path = require('path')

const ROOT = path.join(__dirname, '..')
const SLUGS = ['design-creative', 'payments-commerce', 'infrastructure-data', 'automation-browser']
const lines = SLUGS.map((s) => `  '${s}': 'data:image/jpeg;base64,${readFileSync(path.join(ROOT, 'docs', 'contexts-v2', `${s}.jpg`)).toString('base64')}',`)
writeFileSync(path.join(ROOT, 'src', 'lib', 'contexts-v2-images.ts'),
  `// Written by \`npm run contexts-v2\` from docs/contexts-v2/*.jpg. Do not edit: one byte is another atom id.\nexport const CONTEXTS_V2_IMAGES = {\n${lines.join('\n')}\n} as const\n`)
console.log('src/lib/contexts-v2-images.ts written')
