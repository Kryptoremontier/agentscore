/** Etap 14l — the text of docs/contexts-v2/README.md, made from the documents (a test holds the file equal). */
import { FORMER_CONTEXT_ATOMS } from './canonical-domains'
import { CONTEXTS_V2, contextV2Document, contextV2Id, contextV2Uri } from './contexts-v2'

export function contextsV2Readme(): string {
  const plain = (word: string) => FORMER_CONTEXT_ATOMS.find((f) => f.word === word)!.termId
  const rows = CONTEXTS_V2.map((c) => [
    `## ${c.name}`,
    '',
    `![${c.name}](${c.slug}.jpg)`,
    '',
    `- Description: ${c.description}`,
    `- Document: [${c.slug}.json](${c.slug}.json), ${new TextEncoder().encode(contextV2Document(c)).length.toLocaleString('en-US')} bytes`,
    `- Data (the document's address): \`${contextV2Uri(c)}\``,
    `- Atom id, the same on testnet and mainnet: \`${contextV2Id(c)}\``,
    `- Replaced the plain word \`${c.replaces}\` (\`${plain(c.replaces)}\`) as the trust context in Part B`,
    '',
  ].join('\n'))
  return [
    '# The four new trust contexts as documents (Etap 14l)',
    '',
    'Written by `npm run contexts-v2`. Do not edit by hand.',
    '',
    'Each context below is one pinned Thing document in the shape of the first eight: `name`, `description`, `image`, `url`,',
    'under `"@context":"https://schema.org"` and `"@type":"Thing"`, keys sorted, no whitespace. The image is inside the',
    'document as a `data:image/jpeg;base64,` address (1024 x 1024 JPEG), as on Agriculture, Energy and Safety / Identity.',
    '',
    '**The image is part of the id.** The atom id comes from the bytes of the document, and the image is among them. A',
    'changed image, name or description gives another id, so none of these files changes any more.',
    '',
    'The owner approved the images and created each atom on both networks from `/admin/predicates`, nothing deposited.',
    'Since Part B (2026-12-20) the registry (`src/lib/canonical-domains.ts`) names these atoms; the plain words are listed',
    'in the workshop under "In use elsewhere (ARP’s tree)", and the gate\'s `area` still takes them.',
    '',
    '`draw-images.cjs` is how the images were drawn. The `.jpg` files are the source: do not draw them again.',
    '',
    ...rows,
  ].join('\n')
}
