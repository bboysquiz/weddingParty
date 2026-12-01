import fs from 'node:fs'
import path from 'node:path'
import { DOMParser, XMLSerializer } from '@xmldom/xmldom'

// Only exported Figma artwork enters this pipeline. No artwork is redrawn.
const root = path.resolve(import.meta.dirname, '..')
const out = path.join(root, 'public/figma')
fs.mkdirSync(path.join(out, 'images'), { recursive: true })
const serialize = new XMLSerializer()
const read = name => new DOMParser().parseFromString(fs.readFileSync(path.join(root, 'design', name), 'utf8'), 'image/svg+xml')
const plain = read('frame-7.svg')
const outlined = read('frame-7-outlined.svg')
const elements = node => Array.from(node.childNodes).filter(n => n.nodeType === 1)
const all = node => [node, ...elements(node).flatMap(all)]

for (const doc of [plain, outlined]) {
  for (const image of Array.from(doc.getElementsByTagName('image'))) {
    const uri = image.getAttribute('xlink:href')
    if (!uri?.startsWith('data:')) continue
    const [, mime, bytes] = uri.match(/^data:([^;]+);base64,(.*)$/s)
    const ext = mime === 'image/jpeg' ? 'jpg' : mime.split('/')[1]
    const filename = `${image.getAttribute('id')}.${ext}`
    fs.writeFileSync(path.join(out, 'images', filename), Buffer.from(bytes, 'base64'))
    image.setAttribute('xlink:href', `/figma/images/${filename}`)
  }
}

const scene = elements(outlined.documentElement).find(n => n.localName === 'g')
const sourceScene = elements(plain.documentElement).find(n => n.localName === 'g')
const sourceById = new Map(all(sourceScene).filter(n => n.hasAttribute('id')).map(n => [n.getAttribute('id'), n]))
const placeholderId = [...sourceById].find(([,n]) => n.localName === 'text' && n.textContent === 'имя и фамилия')?.[0]
for (const node of all(scene)) if (node.getAttribute('id') === placeholderId) node.setAttribute('data-name-placeholder', '')
const defs = elements(outlined.documentElement).find(n => n.localName === 'defs')
const defsById = new Map(elements(defs).map(n => [n.getAttribute('id'), n]))
const textOf = node => Array.from(node?.getElementsByTagName('text') || []).map(t => t.textContent.replace(/\u2028/g, '\n')).join('\n')
const textById = id => {
  const n = sourceById.get(id)
  return n?.localName === 'text' ? n.textContent.replace(/\u2028/g, '\n') : textOf(n)
}
const backgrounds = new Set([
  '', 'fxn 2026-09-08 152920569C67518C17 2', 'Rectangle 44', 'Rectangle 20',
  'Rectangle 48', 'Group 90', 'Rectangle 49', 'Rectangle 46', 'Rectangle 49_2',
  'Rectangle 50', 'Rectangle 51', 'c3a8b16172eb27440e0ca5f2f60223b3 2_2',
  'c3a8b16172eb27440e0ca5f2f60223b3 2_3', 'IMG_2386 1', 'Rectangle 52', 'Group 126',
])
const layers = elements(scene).map((node, index) => {
  const id = node.getAttribute('id') || 'frame-background'
  node.setAttribute('data-layer', String(index))
  const source = sourceById.get(id)
  return { index, id, text: textById(id), background: backgrounds.has(node.getAttribute('id') || ''),
    originalText: source?.localName === 'text' ? serialize.serializeToString(source) : null }
})
fs.writeFileSync(path.join(out, 'reference.svg'), serialize.serializeToString(outlined))
fs.writeFileSync(path.join(out, 'reference-text.svg'), serialize.serializeToString(plain))

const metricsPath = path.join(root, 'design/layer-bounds.json')
if (!fs.existsSync(metricsPath)) {
  fs.writeFileSync(path.join(root, 'design/layer-inventory.json'), JSON.stringify(layers, null, 2))
  console.log('Reference SVGs prepared; measure data-layer nodes before generating cropped layers.')
  process.exit(0)
}
const metrics = JSON.parse(fs.readFileSync(metricsPath, 'utf8')).map(([x,y,width,height]) => ({x,y,width,height}))
function references(markup) {
  return [...markup.matchAll(/(?:url\(#([^)]*)\)|(?:xlink:)?href="#([^"]*)")/g)].map(m => m[1] || m[2])
}
for (const layer of layers) {
  const node = elements(scene)[layer.index].cloneNode(true)
  node.removeAttribute('data-layer')
  const box = metrics[layer.index]
  // Filter extents exported by Figma include their shadow/blur padding.
  const filter = node.getAttribute('filter')?.match(/url\(#(.+)\)/)?.[1]
  const extent = filter && defsById.get(filter)
  if (extent?.hasAttribute('x')) {
    box.x = Number(extent.getAttribute('x')); box.y = Number(extent.getAttribute('y'))
    box.width = Number(extent.getAttribute('width')); box.height = Number(extent.getAttribute('height'))
  }
  layer.bounds = box
  layer.blend = null
  if (layer.background && layer.id !== 'Group 90') {
    const modes = all(node).map(n => n.getAttribute('style')?.match(/mix-blend-mode:([^;]+)/)?.[1]).filter(Boolean)
    if (modes.length && new Set(modes).size === 1) {
      layer.blend = modes[0]
    }
  }
  const markup = serialize.serializeToString(node)
  const required = new Set()
  const collect = id => {
    if (required.has(id) || !defsById.has(id)) return
    required.add(id)
    references(serialize.serializeToString(defsById.get(id))).forEach(collect)
  }
  references(markup).forEach(collect)
  const view = layer.background ? [0, box.y, 518, box.height] : [box.x, box.y, box.width, box.height]
  const filename = `layer-${String(layer.index).padStart(2, '0')}.svg`
  const definitions = [...required].map(id => serialize.serializeToString(defsById.get(id))).join('')
  const svg = `<svg aria-hidden="true" fill="none" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${view[2]}" height="${view[3]}" viewBox="${view.join(' ')}" preserveAspectRatio="none">${markup}<defs>${definitions}</defs></svg>`
  fs.mkdirSync(path.join(root, 'src/design/artwork'), { recursive: true })
  fs.writeFileSync(path.join(root, 'src/design/artwork', filename), svg)
  layer.file = filename
}
fs.mkdirSync(path.join(root, 'src/design'), { recursive: true })
fs.writeFileSync(path.join(root, 'src/design/layers.json'), JSON.stringify(layers, null, 2))
console.log(`Imported ${layers.length} Figma layers and 7 original images.`)
