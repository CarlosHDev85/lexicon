// Only local artwork can be rendered. Chat content is always a text node.
const faces = {
  gg: ['Baba celebrando', '#bafd54', 'M4 1h8v2h2v2h1v5h1v4H0v-4h1V5h1V3h2z',
    'M3 7V5h1V4h2v1h1v2H6V6H4v1zm6 0V5h1V4h2v1h1v2h-1V6h-2v1zM4 8h8v3h-2v2H6v-2H4z','M6 11h4v2H6z'],
  rip: ['Calaverita', '#dfc5ff', 'M4 1h8v1h2v2h1v6h-2v2h-2v3H5v-3H3v-2H1V4h1V2h2z',
    'M3 5h4v4H3zm6 0h4v4H9zm-2 5h2v2H7zm0 3h1v2H7zm2 0h1v2H9z','M3 9h2v4H3zm8 0h2v4h-2z'],
  michi: ['Michi sorprendido', '#ffae4f', 'M1 1h2v1h2v2h6V2h2V1h2v11h-2v2H3v-2H1z',
    'M3 6h3v3H3zm7 0h3v3h-3zm-4 4h4v3H6zM7 4h2v2H7z','M7 11h2v2H7z'],
  amor: ['Corazón', '#ff518d','M2 2h4v1h1v1h2V3h1V2h4v2h2v5h-2v2h-2v2h-2v2H6v-2H4v-2H2V9H0V4h2z',
    'M0 7h2v2h2v2h2v2h4v-2h2V9h2V7h2v2h-2v2h-2v2h-2v2H6v-2H4v-2H2V9H0z','M3 4h3v2H4v1H2V5h1z'],
}
const badges = {
  mod:['Moderación','#09865d','M3 10h2l6-7h3v3l-7 6v2H5v-2H3zM2 13h2v2H2z'],
  vip:['VIP','#da277a','M2 6l3-3h6l3 3-6 7z'],
  sub:['Suscripción ficticia','#7952de','M2 4l3 3 3-4 3 4 3-3-1 8H3z'],
  host:['Streamer','#ed4055','M2 5h8v6H2zM11 7l3-2v6l-3-2z'],
}
function icon(kind:string,label:string,paths:string[][]) {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns,'svg')
  svg.setAttribute('viewBox','0 0 16 16')
  svg.setAttribute('class',kind)
  svg.setAttribute('role','img')
  svg.setAttribute('aria-label',label)
  const title = document.createElementNS(ns,'title')
  title.textContent = label
  svg.append(title)
  for (const [fill,d] of paths) {
    const path = document.createElementNS(ns,'path')
    path.setAttribute('fill',fill)
    path.setAttribute('d',d)
    svg.append(path)
  }
  return svg
}
export function badge(key:keyof typeof badges) {
  const [label,bg,shape] = badges[key]
  return icon('badge',label,[[bg,'M0 0h16v16H0z'],['white',shape]])
}
export const codes = Object.keys(faces)
export function emote(code:string) {
  const [label,base,shape,eyes,accent] = faces[code as keyof typeof faces]
  const shade = code==='amor' ? '#bd285e' : '#21152d'
  const detail = code==='amor' ? 'white' : code==='rip' ? '#54cfff' : '#ff528c'
  return icon('emote',label+' :'+code+':',[[base,shape],[shade,eyes],[detail,accent]])
}
export function message(row:HTMLElement,text:string,previous?:string) {
  let count = 0
  for (const part of text.split(/(:[a-z]+:|@[\p{L}\d_]+)/u)) {
    const code = part.slice(1,-1)
    if (part.startsWith(':') && part.endsWith(':') && codes.includes(code) && count++<4) {
      row.append(emote(code))
    } else if (previous && part==='@'+previous) {
      const mention = document.createElement('span')
      mention.className = 'mention'
      mention.textContent = part
      row.append(mention)
    } else row.append(part)
  }
}
