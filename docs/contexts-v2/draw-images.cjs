// Etap 14l: how the four images were drawn (Chromium, 1024 x 1024, JPEG quality 85). The committed .jpg files are
// the source of the documents: an image drawn again may differ by a byte, and one byte is another atom id.
// Do not run this after the owner approved the images.
const { chromium } = require('playwright'); const fs = require('fs')
const icons = {
  'design-creative': { color: '#C77DFF', body: `
    <path d="M512 780 L644 520 L592 262 H432 L380 520 Z"/>
    <circle cx="512" cy="492" r="36"/>
    <path d="M512 528 V780"/>` },
  'payments-commerce': { color: '#2EF2A2', body: `
    <rect x="262" y="342" width="500" height="340" rx="36"/>
    <path d="M262 446 H762"/>
    <rect x="322" y="520" width="104" height="76" rx="12"/>
    <path d="M560 596 H700"/>
    <path d="M620 540 H700"/>` },
  'infrastructure-data': { color: '#3FA9FF', body: `
    <ellipse cx="512" cy="330" rx="210" ry="72"/>
    <path d="M302 330 V694 A210 72 0 0 0 722 694 V330"/>
    <path d="M302 451 A210 72 0 0 0 722 451"/>
    <path d="M302 572 A210 72 0 0 0 722 572"/>` },
  'automation-browser': { color: '#FF8A2A', body: `
    <rect x="232" y="282" width="560" height="460" rx="36"/>
    <path d="M232 382 H792"/>
    <circle cx="292" cy="332" r="10"/><circle cx="336" cy="332" r="10"/><circle cx="380" cy="332" r="10"/>
    <path d="M452 452 L452 652 L506 600 L546 690 L586 672 L546 584 L620 584 Z"/>` },
}
const svg = ({ color, body }) => `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
<defs>
<filter id="g1" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="22"/></filter>
<filter id="g2" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="8"/></filter>
<filter id="g3" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.5"/></filter>
</defs>
<rect width="1024" height="1024" fill="#000"/>
<g fill="none" stroke="${color}" stroke-linecap="round" stroke-linejoin="round">
<g stroke-width="14" opacity="0.45" filter="url(#g1)">${body}</g>
<g stroke-width="11" opacity="0.85" filter="url(#g2)">${body}</g>
<g stroke-width="8" filter="url(#g3)">${body}</g>
<g stroke-width="6">${body}</g>
<g stroke-width="1.5" stroke="#fff" opacity="0.35">${body}</g>
</g></svg>`
;(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1024, height: 1024 }, deviceScaleFactor: 1 })
  for (const [k, v] of Object.entries(icons)) {
    await p.setContent(`<body style="margin:0;background:#000">${svg(v)}</body>`)
    await p.screenshot({ path: require('path').join(__dirname, `${k}.jpg`), type: 'jpeg', quality: Number(process.argv[2] || 85) })
    console.log(k, fs.statSync(require('path').join(__dirname, `${k}.jpg`)).size)
  }
  await b.close()
})()
