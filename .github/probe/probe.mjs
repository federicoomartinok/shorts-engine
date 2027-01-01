// Temporary: renders the demo on the base and on this branch and compares them.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync,statSync } from 'node:fs'
import { resolve } from 'node:path'
import { verificar } from '../../src/verificar.mjs'

const sides={base:resolve(process.argv[2]),head:resolve('.')}
const run=(bin,args,cwd)=>execFileSync(bin,args,{cwd,maxBuffer:1024**3,encoding:'utf8'})
const sha=d=>createHash('sha256').update(d).digest('hex').slice(0,16)

function atoms(data) {
  const list=[]
  for(let i=0;i<data.length;) {
    const n=data.readUInt32BE(i)
    if(n<8) throw Error('unexpected atom size '+n)
    list.push({name:data.toString('latin1',i+4,i+8),body:data.subarray(i+8,i+n)})
    i+=n
  }
  return list
}

async function measure(mp4,dir) {
  const probe=JSON.parse(run('ffprobe',['-v','error','-show_format','-show_streams','-show_packets',
    '-show_data_hash','md5','-of','json',mp4]))
  const data=readFileSync(mp4), list=atoms(data)
  const packets=i=>probe.packets.filter(p=>p.stream_index===i)
    .map(p=>[p.pts,p.dts,p.duration,p.size,p.flags,p.data_hash].join())
  const decoded=args=>run('ffmpeg',['-v','error','-i',mp4,...args,'-'])
  const video=decoded(['-map','0:v','-f','framemd5'])
  const same={
    container:{duration:probe.format.duration,start:probe.format.start_time,bitrate:probe.format.bit_rate},
    streams:probe.streams.map(s=>Object.fromEntries(['codec_name','profile','level','pix_fmt','time_base','start_pts',
      'start_time','duration_ts','duration','nb_frames','bit_rate','color_range','color_space','color_transfer',
      'color_primaries','sample_rate','channels','extradata_size'].filter(k=>k in s).map(k=>[k,s[k]]))),
    packets:[0,1].map(i=>({count:packets(i).length,keys:packets(i).filter(p=>p.split(',')[4].startsWith('K')).length,
      sha:sha(packets(i).join('\n'))})),
    videoFrames:video.split('\n').filter(l=>l && !l.startsWith('#')).length,
    videoFramemd5:sha(video),
    audioMd5:decoded(['-map','0:a','-f','md5']).trim(),
    mdat:sha(list.find(a=>a.name==='mdat').body),
    size:statSync(mp4).size,
    verification:await verificar(mp4,dir)
  }
  return {atoms:list.map(a=>a.name).join(' '),same}
}

const results={}, times={base:[],head:[]}
for(let i=0;i<3;i++) for(const [side,cwd] of Object.entries(sides)) {
  const start=performance.now()
  const out=run(process.execPath,['src/demo.mjs'],cwd)
  times[side].push({process:+((performance.now()-start)/1000).toFixed(1),
    compose:[...out.matchAll(/^  segundos: ([\d.]+)/gm)].map(m=>+(+m[1]).toFixed(2))})
  const {salidas}=JSON.parse(readFileSync(cwd+'/build/demo/aprobado.json'))
  for(const {id,corrida} of salidas) {
    const dir=cwd+'/build/demo/'+id+'/corridas/'+corrida
    const r=await measure(dir+'/salida.mp4',dir)
    const previous=(results[side]??={})[id]
    if(previous && JSON.stringify(previous)!==JSON.stringify(r)) console.log('VARIES BETWEEN RUNS',side,id,JSON.stringify(r))
    results[side][id]=r
  }
}
let differences=0
for(const id of Object.keys(results.base)) {
  for(const side of ['base','head']) console.log(side,id,JSON.stringify(results[side][id]))
  for(const key of Object.keys(results.base[id].same)) {
    const equal=JSON.stringify(results.base[id].same[key])===JSON.stringify(results.head[id].same[key])
    console.log(id,key,equal?'equal':'DIFFERENT')
    if(!equal) differences++
  }
}
console.log('times',JSON.stringify(times))
console.log('differences',differences)
if(differences) process.exitCode=1
