import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { DOMParser, XMLSerializer } from '@xmldom/xmldom'

const root = path.resolve(import.meta.dirname, '..')
const read = (dir, name) => new DOMParser().parseFromString(fs.readFileSync(path.join(root, 'design', dir, name), 'utf8'), 'image/svg+xml')
const serializer = new XMLSerializer()
const elements = node => Array.from(node.childNodes).filter(n => n.nodeType === 1)
const all = node => [node, ...elements(node).flatMap(all)]
const write = (file, data) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, data) }
const definitions = [
  [291, 0], [290, 375], [289, 414], [292, 640],
  [293, 768], [294, 1024], [295, 1280], [296, 1440],
]
const variants = []
const inventory = []
const images = new Set()
const measurementsPath = path.join(root, 'design/current-measurements.json')
const measurements = fs.existsSync(measurementsPath) ? JSON.parse(fs.readFileSync(measurementsPath, 'utf8')) : []
for (const [frame, minWidth] of definitions) {
  const plain = read('current-text', `Frame ${frame}-text.svg`)
  const outlined = read('current-outlined', `Frame ${frame}-outlined.svg`)
  const [,,width,height] = outlined.documentElement.getAttribute('viewBox').split(' ').map(Number)
  for (const doc of [plain, outlined]) {
    for (const image of Array.from(doc.getElementsByTagName('image'))) {
      const uri = image.getAttribute('xlink:href')
      if (!uri?.startsWith('data:')) continue
      const [, mime, encoded] = uri.match(/^data:([^;]+);base64,(.*)$/s)
      const bytes = Buffer.from(encoded, 'base64')
      const hash = createHash('sha256').update(bytes).digest('hex')
      const name = `${hash.slice(0, 20)}.${mime === 'image/jpeg' ? 'jpg' : 'png'}`
      write(path.join(root, 'public/figma/current-images', name), bytes)
      image.setAttribute('xlink:href', `/figma/current-images/${name}`)
      images.add(name)
    }
  }
  const scene = elements(outlined.documentElement).find(n => n.localName === 'g')
  write(path.join(root, 'design/current-outlined-references', `frame-${frame}.svg`), serializer.serializeToString(outlined))
  const originalScene = elements(plain.documentElement).find(n => n.localName === 'g')
  const original = new Map(all(originalScene).filter(n => n.hasAttribute('id')).map(n => [n.getAttribute('id'), n]))
  const texts = Array.from(plain.getElementsByTagName('text'))
  const targets = []
  const textInventory = []
  for (const text of texts) {
    const id = text.getAttribute('id') || text.parentNode.getAttribute('id')
    const content = text.textContent.replace(/\u2028/g, '\n')
    textInventory.push({ id, text: content, fontSize: text.getAttribute('font-size'), parent: text.parentNode.getAttribute('id') })
    const unit = { '365': 'days', '20': 'hours', '50': 'minutes', '40': 'seconds' }[content]
    let kind = unit ? `timer-${unit}` : null
    if (content === 'имя и фамилия') kind = 'name'
    if (content === 'отправить') kind = 'submit'
    if (content.startsWith('открыть')) kind = 'map'
    if (content === 'телеграм') kind = 'telegram'
    if (['обязательно буду!', 'дам ответ позже', 'к сожалению, не получится'].includes(content)) kind = 'attendance'
    if (kind) targets.push({ id, kind, text: content, fontSize: Number(text.getAttribute('font-size')), originalText: serializer.serializeToString(text), parent: text.parentNode.getAttribute('id') })
  }
  for (const node of all(scene)) {
    const target = targets.find(t => t.id === node.getAttribute('id'))
    if (target?.kind === 'name') node.setAttribute('data-name-placeholder', '')
    if (target?.kind.startsWith('timer-')) {
      const dynamic = original.get(target.id).cloneNode(true)
      dynamic.setAttribute('data-countdown', target.kind.slice(6))
      node.parentNode.replaceChild(dynamic, node)
    }
  }
  const layers = elements(scene).map((node, index) => {
    node.setAttribute('data-variant-layer', String(index))
    return { index, id: node.getAttribute('id'), tag: node.localName, text: original.get(node.getAttribute('id'))?.textContent, attributes: Object.fromEntries(Array.from(node.attributes).filter(a => a.name !== 'd').map(a => [a.name, a.value])) }
  })
  const layerById = new Map()
  for (const [index, layer] of elements(scene).entries()) {
    for (const node of all(layer)) {
      if (node.hasAttribute('id')) layerById.set(node.getAttribute('id'), index)
    }
  }
  const svg = `/figma/variants/frame-${frame}.svg`
  write(path.join(root, 'public', svg.slice(1)), serializer.serializeToString(outlined))
  write(path.join(root, 'design/current-references', `frame-${frame}.svg`), serializer.serializeToString(plain))
  const measured = measurements.find(v => v.frame === frame)
  const daysLabel = original.get('days')
  const timerLabels = {
    fontSize: Number(daysLabel.getAttribute('font-size')),
    baseline: Number(daysLabel.getElementsByTagName('tspan')[0].getAttribute('y')),
  }
  const gifts = layers.find(layer => layer.id === 'Rectangle 58')?.attributes
  const giftsBottom = gifts ? Number(gifts.y) + Number(gifts.height) : 0
  const curtains = layers.flatMap(({ index, id, tag, attributes }) => {
    const bounds = measured?.layers[index]
    if (!bounds || tag !== 'rect' || !/16_37_30|13_20_55/.test(id || '')) return []
    const [, y, , height] = bounds
    // The flipped curtain can start behind the gifts block.
    const top = Math.round(attributes.transform ? Math.max(y, giftsBottom) : y)
    return [{ index, top, height: Math.round(y + height) - top }]
  }).sort((first, second) => first.top - second.top)
  const textBounds = text => measured.layers[layerById.get(text.id)]
  const [, venueStart] = textBounds(textInventory.find(text => text.text === '25.07.27'))
  const [, arrivalTop, , arrivalHeight] = textBounds(textInventory.find(text => text.text === '16:00'))
  const [, rsvpTop] = textBounds(textInventory.find(text => text.text.startsWith('планируете ли')))
  const dressText = /^(dress(?: code)?|code|элегантность|романтизм|лаконичность|минимализм|утонченность|комфорт|расслабленность|креатив|выразительность)(?:\n|$)/
  const sectionText = {
    venueStart,
    venueEnd: arrivalTop + arrivalHeight,
    rsvpTop,
    dressLayers: [...new Set(textInventory.filter(text => dressText.test(text.text)).map(text => layerById.get(text.id)))],
  }
  variants.push({ frame, minWidth, width, height, svg, timerLabels, curtains, sectionText,
    targets: targets.map(t => ({ ...t, ...measured?.targets.find(m => m.id === t.id),
      originalText: t.kind === 'name' ? t.originalText : undefined })),
    layers: layers.map(({ index, tag }) => {
      const [, y, , height] = measured?.layers[index] ?? [0, 0, 0, 0]
      return { index, background: tag === 'rect', centerY: Math.round(y + height / 2) }
    }),
  })
  inventory.push({ frame, width, height, texts: textInventory, layers })
}
write(path.join(root, 'src/design/variants.json'), JSON.stringify(variants, null, 2))
write(path.join(root, 'design/current-inventory.json'), JSON.stringify(inventory, null, 2))
console.log(`Imported ${variants.length} wedding frames; ${images.size} unique Figma images.`)
