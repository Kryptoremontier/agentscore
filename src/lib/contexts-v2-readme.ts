/** Etap 14l — the text of docs/contexts-v2/README.md, made from the documents (a test holds the file equal). */
import { CANONICAL_DOMAINS_REGISTRY } from './canonical-domains'
import { CONTEXTS_V2, contextV2Document, contextV2Id, contextV2Uri } from './contexts-v2'

export function contextsV2Readme(): string {
  const plain = (word: string) => CANONICAL_DOMAINS_REGISTRY.find((d) => d.payload === word)!.termId
  const rows = CONTEXTS_V2.map((c) => [
    `## ${c.name}`,
    '',
    `![${c.name}](${c.slug}.jpg)`,
    '',
    `- Description: ${c.description}`,
    `- Document: [${c.slug}.json](${c.slug}.json), ${new TextEncoder().encode(contextV2Document(c)).length.toLocaleString('en-US')} bytes`,
    `- Data (the document's address): \`${contextV2Uri(c)}\``,
    `- Atom id, the same on testnet and mainnet: \`${contextV2Id(c)}\``,
    `- Replaces the plain word \`${c.replaces}\` (\`${plain(c.replaces)}\`) in Part B`,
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
    '**The image is part of the id.** The atom id comes from the bytes of the document, and the image is among them. Nothing',
    'here is pinned and no atom exists yet: both wait for the owner to approve the images. A changed image, name or',
    'description gives another id, so after the approval none of these files changes.',
    '',
    'The owner creates each atom on both networks from `/admin/predicates` ("The core writes these"), nothing deposited.',
    'The registry (`src/lib/canonical-domains.ts`) keeps the plain words until all four exist on both networks (Part B).',
    '',
    '`draw-images.cjs` is how the images were drawn. The `.jpg` files are the source: do not draw them again after the approval.',
    '',
    ...rows,
  ].join('\n')
}
