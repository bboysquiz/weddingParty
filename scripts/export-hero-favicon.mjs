import fs from 'node:fs'
import path from 'node:path'
import { DOMParser, XMLSerializer } from '@xmldom/xmldom'

// Reuse the exact heart and blur from the Figma export, without redrawing it.
const root = path.resolve(import.meta.dirname, '..')
const source = fs.readFileSync(path.join(root, 'public/figma/variants/frame-296.svg'), 'utf8')
const doc = new DOMParser().parseFromString(source, 'image/svg+xml')
const heart = Array.from(doc.getElementsByTagName('g')).find(node => node.getAttribute('id') === 'Vector_5')
if (!heart) throw new Error('Hero heart is missing from Figma frame 296')
const filterId = heart.getAttribute('filter').match(/url\(#(.+)\)/)[1]
const filter = Array.from(doc.getElementsByTagName('filter')).find(node => node.getAttribute('id') === filterId)
if (!filter) throw new Error('Hero heart filter is missing')
const viewBox = ['x', 'y', 'width', 'height'].map(name => filter.getAttribute(name)).join(' ')
const icon = heart.cloneNode(true)
icon.removeAttribute('data-variant-layer')
const serialize = node => new XMLSerializer().serializeToString(node)
fs.writeFileSync(path.join(root, 'public/figma/hero-heart.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="${viewBox}"><defs>${serialize(filter)}</defs>${serialize(icon)}</svg>\n`)
