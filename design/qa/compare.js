const imageData = new Map()
async function inline(svg) {
  for (const node of svg.querySelectorAll('image')) {
    const href = node.getAttribute('xlink:href') || node.getAttribute('href')
    if (!imageData.has(href)) imageData.set(href, fetch(href).then(r => r.blob()).then(blob => new Promise(resolve => {
      const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.readAsDataURL(blob)
    })))
    node.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', await imageData.get(href))
  }
}
async function raster(svg, width, height) {
  svg.setAttribute('width', width); svg.setAttribute('height', height)
  await inline(svg)
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], {type:'image/svg+xml'}))
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height
    const context = canvas.getContext('2d', {willReadFrequently:true})
    context.drawImage(image, 0, 0)
    return context
  } finally { URL.revokeObjectURL(url) }
}
export async function compare(svg, frame) {
  const variants = await (await fetch('/src/design/variants.json')).json()
  const variant = variants.find(v => v.frame === frame)
  const source = new DOMParser().parseFromString(await(await fetch(`/design/current-outlined-references/frame-${frame}.svg`)).text(), 'image/svg+xml').documentElement
  const actual = svg.cloneNode(true)
  const a = await raster(source, variant.width, variant.height)
  const b = await raster(actual, variant.width, variant.height)
  for (const target of variant.targets.filter(t => t.kind.startsWith('timer-'))) {
    const [x,y,w,h] = target.bounds
    for (const context of [a,b]) {context.fillStyle='#fff';context.fillRect(x-10,y-20,w+20,h+40)}
  }
  const expected = a.getImageData(0,0,variant.width,variant.height).data
  const received = b.getImageData(0,0,variant.width,variant.height).data
  let differentPixels=0,maxDifference=0,totalDifference=0
  let minX=variant.width,minY=variant.height,maxX=-1,maxY=-1
  for (let i=0;i<expected.length;i+=4) {
    let different=false
    for(let channel=0;channel<4;channel++) {
      const difference=Math.abs(expected[i+channel]-received[i+channel])
      if(difference)different=true
      maxDifference=Math.max(maxDifference,difference);totalDifference+=difference
    }
    if(different){
      differentPixels++
      const x=(i/4)%variant.width,y=Math.floor(i/4/variant.width)
      minX=Math.min(minX,x);maxX=Math.max(maxX,x)
      minY=Math.min(minY,y);maxY=Math.max(maxY,y)
    }
  }
  return {frame,width:variant.width,height:variant.height,differentPixels,maxDifference,totalDifference,
    differenceBounds:differentPixels?[minX,minY,maxX+1,maxY+1]:null}
}

export async function checkAuroraCoverage(svg, index) {
  const region=svg.querySelector(`[data-aurora-region="${index}"]`)
  const original=region.previousElementSibling
  const box=original.getBBox(),matrix=original.getCTM()
  const points=[[box.x,box.y],[box.x+box.width,box.y],[box.x,box.y+box.height],[box.x+box.width,box.y+box.height]].map(([x,y])=>new DOMPoint(x,y).matrixTransform(matrix))
  const x=Math.min(...points.map(p=>p.x)),y=Math.min(...points.map(p=>p.y))
  const width=Math.ceil(Math.max(...points.map(p=>p.x))-x),height=Math.ceil(Math.max(...points.map(p=>p.y))-y)
  const isolate=node=>{
    const result=svg.cloneNode(true)
    result.setAttribute('viewBox',`${x} ${y} ${width} ${height}`)
    const scene=[...result.children].find(n=>n.localName==='g')
    scene.replaceChildren(node.cloneNode(true))
    return result
  }
  const staticRect=original.cloneNode(true)
  staticRect.style.visibility='visible'
  const expected=(await raster(isolate(staticRect),width,height)).getImageData(0,0,width,height).data
  const composition=document.createElementNS(svg.namespaceURI,'g')
  composition.append(staticRect.cloneNode(true),region.cloneNode(true))
  const actual=(await raster(isolate(composition),width,height)).getImageData(0,0,width,height).data
  let lostCoveragePixels=0,maxAlphaLoss=0
  for(let i=3;i<expected.length;i+=4){
    const loss=expected[i]-actual[i]
    if(loss>1)lostCoveragePixels++
    maxAlphaLoss=Math.max(maxAlphaLoss,loss)
  }
  return {index,width,height,lostCoveragePixels,maxAlphaLoss}
}

