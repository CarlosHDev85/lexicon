import { build } from 'esbuild'
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const test = process.argv.includes('--test')
const office = process.argv.includes('--office')
if (test && office) throw Error('Use --test or --office separately.')
const out = resolve(test ? 'target/mac-test' : office ? 'target/mac-office' : 'target/mac')
const name = office ? 'Lexicon-Oficina' : 'Lexicon'
const app = out+'/'+name+'.app'
const bin = app+'/Contents/MacOS/Lexicon'
const resources = app+'/Contents/Resources'
const run = (tool,...args) => execFileSync(tool,args,{stdio:'inherit'})
rmSync(app,{recursive:true,force:true})
mkdirSync(app+'/Contents/MacOS',{recursive:true})
mkdirSync(resources+'/web',{recursive:true})
const plist = app+'/Contents/Info.plist'
cpSync('macos/Info.plist',plist)
if (test || office) {
  run('plutil','-replace','CFBundleIdentifier','-string','dev.lexicon.companion.'+(test?'test':'office'),plist)
}
if (office) {
  run('plutil','-replace','CFBundleName','-string','LexiCon Oficina',plist)
  run('plutil','-insert','CFBundleDisplayName','-string','LexiCon Oficina',plist)
}
cpSync('src/prompts',resources+'/prompts',{recursive:true})
cpSync('src/styles.css',resources+'/web/styles.css')
const policy = "default-src 'none'; style-src 'self'; script-src 'self'; base-uri 'none'; form-action 'none'"
const html = readFileSync('src/index.html','utf8')
  .replace('<meta charset="utf-8">','<meta charset="utf-8">\n  <meta http-equiv="Content-Security-Policy" content="'+policy+'">')
  .replace('  <script defer src="vosk.js"></script>\n','')
writeFileSync(resources+'/web/index.html',html)
await build({
  entryPoints:['src/app.ts'],bundle:true,tsconfigRaw:'{}',target:'safari17',
  outfile:resources+'/web/app.js',minify:!test,
  banner:office ? {js:'window.LEXICON_OFFICE = true;'} : {},
  plugins:[{name:'mac-voice',setup(ctx){
    ctx.onResolve({filter:/^\.\/voice$/},()=>({path:resolve('macos/voice.ts')}))
  }}]
})
// Reuse the desktop icon's embedded PNG sizes without resampling.
function chunk(tag,data) {
  const header = Buffer.alloc(8)
  header.write(tag)
  header.writeUInt32BE(data.length+8,4)
  return Buffer.concat([header,data])
}
const ico = readFileSync('icons/icon.ico')
const images = new Map()
for (let i=0; i<ico.readUInt16LE(4); i++) {
  const entry = 6+i*16
  const start = ico.readUInt32LE(entry+12)
  const png = ico.subarray(start,start+ico.readUInt32LE(entry+8))
  if (png.toString('ascii',1,4)!=='PNG') throw Error('Expected a PNG icon')
  images.set(ico[entry] || 256,png)
}
const sizes = {icp4:16,icp5:32,icp6:64,ic07:128,ic08:256,ic11:32,ic12:64,ic13:256}
const icons = Object.entries(sizes).map(([tag,size])=>chunk(tag,images.get(size)))
writeFileSync(resources+'/Lexicon.icns',chunk('icns',Buffer.concat(icons)))
const sources = readdirSync('macos').filter(f=>f.endsWith('.swift')).map(f=>'macos/'+f)
const host = process.arch==='arm64' ? 'arm64' : 'x86_64'
const targets = test ? [host] : ['arm64','x86_64']
for (const arch of targets) {
  run('xcrun','swiftc','-swift-version','5','-target',arch+'-apple-macosx14.0',
      '-module-cache-path',resolve('target/mac-modules'),...(test?['-D','TESTING']:['-O']),
      ...sources,'-o',test ? bin : out+'/Lexicon-'+arch)
}
if (!test) run('xcrun','lipo','-create',...targets.map(arch=>out+'/Lexicon-'+arch),'-output',bin)
run('codesign','--force','--sign','-',app)
run('codesign','--verify','--strict','--all-architectures',app)
if (test) {
  rmSync(out+'/result.txt',{force:true})
  if (!process.argv.includes('--build-only')) run(bin)
} else {
  run('ditto','-c','-k','--keepParent',app,out+'/'+name+'-macOS.zip')
  console.log(app)
}
