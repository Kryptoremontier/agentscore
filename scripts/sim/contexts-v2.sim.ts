/**
 * Etap 14l — the second half of `npm run contexts-v2`: docs/contexts-v2/<slug>.json (the exact bytes
 * to pin) and docs/contexts-v2/README.md (the ids), from the app's own modules. Writes files only:
 * no network, nothing pinned, nothing sent.
 */
import { it } from 'vitest'
import { writeFileSync } from 'node:fs'
import path from 'node:path'
import { CONTEXTS_V2, contextV2Document, contextV2Id, contextV2Uri } from '../../src/lib/contexts-v2'
import { contextsV2Readme } from '../../src/lib/contexts-v2-readme'

it('writes the four documents and their ids', () => {
  const dir = path.join(__dirname, '..', '..', 'docs', 'contexts-v2')
  for (const c of CONTEXTS_V2) writeFileSync(path.join(dir, `${c.slug}.json`), contextV2Document(c))
  writeFileSync(path.join(dir, 'README.md'), contextsV2Readme())
  for (const c of CONTEXTS_V2) console.log(`${c.name}\n  ${contextV2Uri(c)}\n  ${contextV2Id(c)}`)
})
