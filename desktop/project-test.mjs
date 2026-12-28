import assert from 'node:assert/strict'
import { buildSync } from 'esbuild'

const {outputFiles} = buildSync({entryPoints:['src/project.ts'],bundle:true,format:'esm',tsconfigRaw:'{}',target:'es2022',write:false})
const {localProject} = await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))
const terms = localProject('Un videojuego realista','Quiero mejorar la iluminación y las texturas')
assert.equal(terms.length,10)
assert.equal(new Set(terms.map(o => o.w)).size,terms.length)
assert.ok(terms.every(o => o.d && o.eg && o.why))
assert.ok(terms.some(o => o.w === 'oclusión ambiental' && /luz ambiental/.test(o.d)))
assert.ok(terms.some(o => o.w === 'filtrado anisotrópico' && /texturas/.test(o.d)))
const skin = localProject('Videojuego realista','Quiero mejorar la piel del rostro')
assert.equal(skin[0].w,'dispersión subsuperficial')
assert.deepEqual(localProject('','Quiero mejorar la piel'),[])
assert.deepEqual(localProject('Una novela',''),[])
assert.ok(!localProject('Una novela','Quiero una historia emotiva').some(o => o.w === 'oclusión ambiental'))
console.log('Project vocabulary tests passed')
