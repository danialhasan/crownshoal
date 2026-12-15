import {readFileSync as read,writeFileSync as write,mkdirSync} from 'node:fs'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
let esbuild
try{esbuild=require('esbuild')}catch{esbuild=require('../../node_modules/esbuild')}
const {outputFiles}=await esbuild.build({entryPoints:['main.js'],define:{GAME_VERSION:JSON.stringify(JSON.parse(read('../../package.json','utf8')).version)},bundle:true,format:'iife',minify:true,write:false})
const txt=f=>read(f,'utf8')
const data=(f,t)=>'data:'+t+';base64,'+read('assets/'+f).toString('base64')
const mission=process.argv[3]?'window.STARWAKE_MISSION='+JSON.stringify(JSON.parse(txt(process.argv[3]))).replaceAll('<','\\u003c')+';':''
const html=txt('game.html').replace('/*stylesheet*/',()=>txt('game.css')+'\n'+txt('welcome.css')+'\n'+txt('dock.css')+'\n'+txt('../../src/playerFeedback.css')).replaceAll('@crown',data('crown.svg','image/svg+xml')).replaceAll('@harbor',data('starwake.webp','image/webp')).replace('@pixel',data('pixel.woff2','font/woff2')).replace('@body',data('body.woff2','font/woff2')).replace('/*bundle*/',()=>mission+outputFiles[0].text).replace('FONT_LICENSES',()=>['jersey-10','nunito-sans'].map(f=>txt('assets/'+f+'.txt')).join('\n'))
const dir=process.argv[2]||'.'
mkdirSync(dir,{recursive:true});write(dir+'/Play.html',html)
if(!mission)write(dir+'/Live.html',html.replace('<script>','<script>window.STARWAKE_LIVE=true;').replace('<title>Crownshoal • Starwake','<title>Real-time fleets • Crownshoal'))
if(!mission)write(dir+'/Naval.html',html.replace('<script>','<script>window.STARWAKE_NAVAL=true;').replace('<title>Crownshoal • Starwake','<title>Open Sea • Crownshoal'))

// Set the demo route without a network load or a separate save implementation.
if(!mission)write(dir+'/Horizon.html',html.replace('<script>',"<script>if(!location.hash)location.hash='horizon';").replace('<title>Crownshoal • Starwake','<title>Horizon • Crownshoal'))
