# The four new trust contexts as documents (Etap 14l)

Written by `npm run contexts-v2`. Do not edit by hand.

Each context below is one pinned Thing document in the shape of the first eight: `name`, `description`, `image`, `url`,
under `"@context":"https://schema.org"` and `"@type":"Thing"`, keys sorted, no whitespace. The image is inside the
document as a `data:image/jpeg;base64,` address (1024 x 1024 JPEG), as on Agriculture, Energy and Safety / Identity.

**The image is part of the id.** The atom id comes from the bytes of the document, and the image is among them. A
changed image, name or description gives another id, so none of these files changes any more.

The owner approved the images and created each atom on both networks from `/admin/predicates`, nothing deposited.
Since Part B (2026-12-20) the registry (`src/lib/canonical-domains.ts`) names these atoms; the plain words are listed
in the workshop under "In use elsewhere (ARP’s tree)", and the gate's `area` still takes them.

`draw-images.cjs` is how the images were drawn. The `.jpg` files are the source: do not draw them again.

## Design / Creative

![Design / Creative](design-creative.jpg)

- Description: A category for visual and interface design, image, video and audio generation, branding, and creative tools.
- Document: [design-creative.json](design-creative.json), 30,728 bytes
- Data (the document's address): `ipfs://bafkreig7nd2ag7iskgs36skkheirx5ahdsuuexixkicbw5q5fflml7cr5a`
- Atom id, the same on testnet and mainnet: `0xcc410ee9d5a56970576ea55cb5b57427335e0dd4533bcced96dac1355c0af258`
- Replaced the plain word `design` (`0x1392c1e72e3408bd41c4d2b670e4ac4371ca30c1b92b43b15d8b25a6954cb066`) as the trust context in Part B

## Payments / Commerce

![Payments / Commerce](payments-commerce.jpg)

- Description: A category for payments, checkout, invoicing and billing, online stores, and commerce between people and agents.
- Document: [payments-commerce.json](payments-commerce.json), 35,482 bytes
- Data (the document's address): `ipfs://bafkreiccxq52xuepkzh6stmu5npvsxla2wftiu27bcd2kk4mgakglqwb6a`
- Atom id, the same on testnet and mainnet: `0x529d4af3e9a9c78572ef1cd509ed21e10e5cb9c6cbf90e4c3f2ef66542d36300`
- Replaced the plain word `payment` (`0xdf8da6c901961b14f138e608273e9e2bd3556b8cc8dd26b93002eef1f0a62b21`) as the trust context in Part B

## Infrastructure / Data

![Infrastructure / Data](infrastructure-data.jpg)

- Description: A category for cloud hosting, deployment, databases, data pipelines and storage, and monitoring systems.
- Document: [infrastructure-data.json](infrastructure-data.json), 45,756 bytes
- Data (the document's address): `ipfs://bafkreifspyrzwcysmluuzrarpxhowfkzjwdyyqqozawcrpdljbf5amch64`
- Atom id, the same on testnet and mainnet: `0x56e67ff52fe7f93f4c87ff6f1fa31d07f2c3f2c1bf5fb694c106224e33741ead`
- Replaced the plain word `infrastructure` (`0x9e08c80d8ffa7aea2106af03322b54e621446749edc5789102bee4060e333885`) as the trust context in Part B

## Automation / Browser

![Automation / Browser](automation-browser.jpg)

- Description: A category for browser automation, web scraping and testing, and workflows that run steps across apps.
- Document: [automation-browser.json](automation-browser.json), 46,381 bytes
- Data (the document's address): `ipfs://bafkreiblcx7wim7pfx2uzkz2m2hz76q5z4hrf24bidbgvv4mhmuceojvoe`
- Atom id, the same on testnet and mainnet: `0xc7fd91390891924d22710a7ee13e54732e308bd248478a9134cd3dbcafff636b`
- Replaced the plain word `automation` (`0x39e20dc1a2c652c61c6038fa4c27eb04468c3e787dabd3d9944e01412b8a0564`) as the trust context in Part B
