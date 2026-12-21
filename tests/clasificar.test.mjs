import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { appendFileSync,cpSync,existsSync,globSync,mkdirSync,mkdtempSync,readFileSync,renameSync,rmSync,writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename,dirname,join,posix,resolve } from 'node:path'
import { DOCUMENTOS,EXCLUIDOS,PRUEBAS,modo } from '../scripts/clasificar.mjs'
import { descubrir } from '../scripts/grupos.mjs'

test('solo la lista cerrada de documentos va por el camino corto',()=>{
  assert.equal(modo(['README.md']),'corto')
  assert.equal(modo(DOCUMENTOS),'corto')
  for(const otro of ['ERRORS.md','LICENSE','package.json','src/demo.mjs','tests/oro.test.mjs','.github/workflows/ci.yml',
    'scripts/clasificar.mjs','docs/nuevo.md','docs/README.md','README.md/x','./README.md','readme.md','README.md\n']) {
    assert.equal(modo([otro]),'completo',otro)
    assert.equal(modo(['README.md',otro]),'completo',otro)
  }
  // Un renombre llega como dos nombres. Sin cambios a la vista no hay nada seguro.
  assert.equal(modo(['README.md','LEEME.md']),'completo')
  assert.equal(modo([]),'completo')
})

test('la orden que usa CI lee nombres separados por NUL',()=>{
  const correr=input=>spawnSync(process.execPath,['scripts/clasificar.mjs','modo'],{input,windowsHide:true,encoding:'utf8'})
  for(const [entrada,esperado] of [['README.md\0docs/about.md\0','corto'],['README.md\0src/voz.mjs\0','completo'],['','completo']]) {
    const {status,stdout}=correr(entrada)
    assert.equal(status,0)
    assert.equal(stdout,'modo='+esperado+'\n')
  }
})

test('los documentos de la lista existen',()=>{
  for(const d of DOCUMENTOS) assert.ok(existsSync(d),d)
})

// Un documento que no está en ninguna lista corre todo sin avisar: acá avisa.
test('cada .md versionado está en la lista o excluido con su motivo',()=>{
  const {status,stdout}=spawnSync('git',['ls-files','-z','--','*.md'],{windowsHide:true,encoding:'utf8'})
  assert.equal(status,0)
  const versionados=stdout.split('\0').filter(Boolean)
  assert.ok(versionados.includes('README.md') && versionados.includes('docs/about.md'))
  const sinLista=versionados.filter(a=>!DOCUMENTOS.includes(a) && !(a in EXCLUIDOS))
  assert.deepEqual(sinLista,[],'Sumalo a DOCUMENTOS o a EXCLUIDOS, con su motivo, en scripts/clasificar.mjs')
  for(const [a,motivo] of Object.entries(EXCLUIDOS)) {
    assert.ok(versionados.includes(a),a)
    assert.ok(!DOCUMENTOS.includes(a),a)
    assert.ok(motivo.trim().length>20,a)
    assert.equal(modo([a]),'completo',a)
  }
  assert.equal(new Set(DOCUMENTOS).size,DOCUMENTOS.length)
  // Solo documentos: nada de código, datos ni recursos.
  for(const d of DOCUMENTOS) assert.match(d,/\.md$/,d)
  // Lo que viaja en el paquete nunca va por el camino corto.
  const {files}=JSON.parse(readFileSync('package.json','utf8'))
  for(const d of DOCUMENTOS) assert.ok(!files.includes(d),d)
})

// Un archivo de prueba y los módulos de tests/ que importa.
const textos=new Map(globSync('tests/**/*.mjs').map(a=>a.replaceAll('\\','/')).map(a=>[a,readFileSync(a,'utf8')]))
function alcance(archivo,visto=new Set()) {
  if(visto.has(archivo) || !textos.has(archivo)) return visto
  visto.add(archivo)
  for(const [,ruta] of textos.get(archivo).matchAll(/(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g))
    alcance(posix.join(dirname(archivo),ruta),visto)
  return visto
}
// Nombra un documento de la lista, o la carpeta docs con la que podría armar su ruta.
const lee=(texto,documentos)=>/['"`/]docs['"`/]/.test(texto) || documentos.some(d=>texto.includes(basename(d)))
const faltan=(documentos,pruebas)=>descubrir().filter(a=>!pruebas.includes(a) &&
  [...alcance(a)].some(m=>lee(textos.get(m)??'',documentos)))

test('toda prueba que lee un documento de la lista corre en el camino corto',()=>{
  for(const p of PRUEBAS) assert.ok(existsSync(p),p)
  assert.deepEqual(faltan(DOCUMENTOS,PRUEBAS),[],'Sumalas a PRUEBAS en scripts/clasificar.mjs')
  // Controles: sacar una prueba de la lista, o sumar un documento que otra lee, se nota.
  assert.deepEqual(faltan(DOCUMENTOS,PRUEBAS.filter(p=>p!=='tests/paquete-instalado.test.mjs')),['tests/paquete-instalado.test.mjs'])
  assert.deepEqual(faltan([...DOCUMENTOS,'ERRORS.md'],PRUEBAS),['tests/errores.test.mjs'])
})

// El workflow decide qué se saltea: estos controles leen su texto.
const ci=readFileSync('.github/workflows/ci.yml','utf8').replaceAll('\r','')
const trabajo=nombre=>ci.slice(ci.indexOf('\n  '+nombre+':\n'),ci.indexOf('\n\n',ci.indexOf('\n  '+nombre+':\n')+1))

test('las máquinas de pruebas no esperan a nadie y clasifican antes de instalar',()=>{
  for(const nombre of ['grupo','windows']) {
    assert.doesNotMatch(trabajo(nombre),/\n    needs:/,nombre)
    assert.match(trabajo(nombre),/\n    if: github\.event_name != 'push'\n/,nombre)
  }
  assert.match(trabajo('windows'),/\n    steps: \*pasos$/)
  const pasos=trabajo('grupo').split('\n    steps: &pasos\n')[1].split(/\n(?=      - )/)
  assert.match(pasos[0],/^      - uses: actions\/checkout@/)
  assert.match(pasos[1],/^      - id: modo\n/)
  // Después de clasificar, ningún paso corre sin mirar qué se clasificó.
  const condiciones=pasos.slice(2).map(p=>/^      - (?:id: pruebas\n        )?if: (.+)\n/.exec(p)?.[1])
  assert.deepEqual(condiciones,[
    "steps.modo.outputs.trabajo != 'nada'",
    "steps.modo.outputs.trabajo != 'nada'",
    "steps.modo.outputs.trabajo != 'nada'",
    "steps.modo.outputs.trabajo != 'nada'",
    "steps.modo.outputs.trabajo != 'nada' && steps.modo.outputs.trabajo != 'documentos'",
    "steps.modo.outputs.trabajo != 'nada' && steps.modo.outputs.trabajo != 'documentos' && matrix.parte == 1",
    "steps.modo.outputs.trabajo == 'documentos'"
  ])
})

test('el paso que clasifica corre todo salvo que la copia de la base diga corto',()=>{
  const paso=trabajo('grupo').split(/\n(?=      - )/).find(p=>p.startsWith('      - id: modo\n'))
  // Un solo lugar baja de "pruebas", y solo con la respuesta exacta.
  assert.equal(paso.match(/trabajo=/g).length,4)
  assert.match(paso,/\n          trabajo=pruebas\n          if \[\[ "\$EVENTO" == pull_request && -n "\$BASE" && "\$BASE" == "\$PRINCIPAL" \]\]; then\n/)
  assert.match(paso,/\n            dijo="\$\(clasificar\)" \|\| dijo=\n/)
  assert.match(paso,/\n            if \[\[ "\$dijo" == modo=corto \]\]; then\n              trabajo=nada\n/)
  assert.match(paso,/git show 'HEAD\^1:scripts\/clasificar\.mjs' > "\$RUNNER_TEMP\/clasificar\.mjs" &&\n/)
  assert.match(paso,/node "\$RUNNER_TEMP\/clasificar\.mjs" modo < "\$RUNNER_TEMP\/cambios"\n/)
})

test('el workflow no se filtra por rutas y los dos checks miran a todas las máquinas',()=>{
  assert.doesNotMatch(ci,/^\s*paths(-ignore)?:/m)
  assert.match(trabajo('prueba'),/\n    needs: \[liviano, grupo\]\n    if: always\(\)\n/)
  assert.match(trabajo('prueba-windows'),/\n    needs: \[liviano, grupo, windows\]\n    if: always\(\)\n/)
  for(const [nombre,necesita] of [['prueba',['liviano','grupo']],['prueba-windows',['liviano','grupo','windows']]]) {
    const t=trabajo(nombre)+'\n'
    assert.match(t,/\n      - run: test "\$\{\{ needs\.liviano\.result \}\}" = success\n/,nombre)
    for(const n of necesita.slice(1)) assert.ok(t.includes('\n      - run: test "${{ needs.'+n+'.result }}" = "$ESPERADO"\n'),nombre+' '+n)
    assert.match(t,/\n      ESPERADO: \$\{\{ github\.event_name == 'push' && 'skipped' \|\| 'success' \}\}\n/,nombre)
    assert.match(t,/\n        run: node scripts\/comparar\.mjs/,nombre)
  }
  // Las salidas declaradas alcanzan para todas las partes de cada matriz.
  for(const nombre of ['grupo','windows']) {
    const partes=JSON.parse(/\n        parte: (\[[\d, ]+\])\n/.exec(trabajo(nombre))[1])
    assert.deepEqual(partes,partes.map((_,i)=>i+1))
    assert.deepEqual([...trabajo(nombre).matchAll(/\n      (g\d+): \$\{\{ steps\.pruebas\.outputs\.(g\d+) \|\| steps\.modo\.outputs\.(g\d+) \}\}/g)].map(m=>m.slice(1)),
      partes.map(p=>['g'+p,'g'+p,'g'+p]))
  }
})

// El paso tal cual está escrito, sobre un repositorio de juguete: una base con
// este clasificador, un PR y su mezcla, que es lo que CI tiene en HEAD.
test('el paso que clasifica, corrido de verdad',t=>{
  const paso=trabajo('grupo').split(/\n(?=      - )/).find(p=>p.startsWith('      - id: modo\n'))
  const orden=paso.split('\n        run: |\n')[1].split('\n').map(l=>l.slice(10)).join('\n')
  const raiz=mkdtempSync(join(tmpdir(),'clasificar-'))
  t.after(()=>rmSync(raiz,{recursive:true,force:true}))
  const repo=join(raiz,'repo')
  const correr=(programa,args,opciones)=>spawnSync(programa,args,{cwd:repo,windowsHide:true,encoding:'utf8',...opciones})
  const git=(...args)=>{
    const r=correr('git',['-c','user.name=prueba','-c','user.email=prueba','-c','core.autocrlf=false','-c','commit.gpgsign=false',...args])
    assert.equal(r.status,0,args.join(' ')+'\n'+r.stderr)
    return r.stdout.trim()
  }
  // En Windows, el bash de Git y no el de WSL.
  const bash=process.platform==='win32' ? resolve(spawnSync('git',['--exec-path'],{encoding:'utf8',windowsHide:true}).stdout.trim(),'../../../bin/bash.exe') : 'bash'
  mkdirSync(join(repo,'scripts'),{recursive:true})
  mkdirSync(join(repo,'src'))
  spawnSync('git',['init','-q','-b','main',repo],{windowsHide:true})
  cpSync('scripts/clasificar.mjs',join(repo,'scripts/clasificar.mjs'))
  writeFileSync(join(repo,'README.md'),'a\n')
  writeFileSync(join(repo,'src/a.mjs'),'a\n')
  git('add','-A')
  git('commit','-q','--no-verify','-m','base')
  writeFileSync(join(raiz,'paso.sh'),'set -eo pipefail\n'+orden+'\n')
  let n=0
  function caso(cambiar,entorno={},mezclar=true) {
    git('checkout','-q','-B','pr','main')
    cambiar()
    git('add','-A')
    git('commit','-q','--no-verify','--allow-empty','-m','cambio')
    if(mezclar) {
      git('checkout','-q','-B','mezcla','main')
      git('merge','-q','--no-ff','--no-verify','-m','mezcla','pr')
    }
    const temp=join(raiz,'temp'+(++n))
    mkdirSync(temp)
    const salida=join(temp,'salida')
    const r=correr(bash,[join(raiz,'paso.sh').replaceAll('\\','/')],{env:{...process.env,RUNNER_TEMP:temp.replaceAll('\\','/'),
      GITHUB_OUTPUT:salida.replaceAll('\\','/'),GITHUB_STEP_SUMMARY:join(temp,'resumen').replaceAll('\\','/'),
      EVENTO:'pull_request',BASE:'main',PRINCIPAL:'main',PARTE:'1',TOTAL:'5',RUNNER_OS:'Linux',...entorno}})
    assert.equal(r.status,0,r.stderr)
    return readFileSync(salida,'utf8').trim().split('\n')
  }
  const leeme=()=>appendFileSync(join(repo,'README.md'),'b\n')
  const codigo=()=>appendFileSync(join(repo,'src/a.mjs'),'b\n')
  const TODO=['trabajo=pruebas']

  // Solo documentos: una máquina corre las pruebas que los leen y las demás, nada.
  assert.deepEqual(caso(leeme),['g1=corto:1:5','trabajo=documentos'])
  assert.deepEqual(caso(leeme,{PARTE:'3'}),['g3=corto:3:5','trabajo=nada'])
  assert.deepEqual(caso(leeme,{RUNNER_OS:'Windows',TOTAL:'6'}),['g1=corto:1:6','trabajo=nada'])
  // Todo lo demás corre todo, y no deja dicho "corto".
  assert.deepEqual(caso(()=>{ leeme(); codigo() }),TODO)
  assert.deepEqual(caso(()=>appendFileSync(join(repo,'scripts/clasificar.mjs'),'// otro\n')),TODO)
  assert.deepEqual(caso(()=>{
    leeme()
    mkdirSync(join(repo,'.github/workflows'),{recursive:true})
    writeFileSync(join(repo,'.github/workflows/ci.yml'),'on: push\n')
  }),TODO)
  // Un PR que cambia el clasificador para que todo sea documento: decide la copia de la base.
  assert.deepEqual(caso(()=>{
    const ruta=join(repo,'scripts/clasificar.mjs')
    const antes=readFileSync(ruta,'utf8')
    const despues=antes.replace('archivos.every(a=>DOCUMENTOS.includes(a))','true')
    assert.notEqual(despues,antes)
    writeFileSync(ruta,despues)
    codigo()
  }),TODO)
  assert.deepEqual(caso(()=>renameSync(join(repo,'README.md'),join(repo,'LEEME.md'))),TODO)
  assert.deepEqual(caso(()=>{}),TODO)
  assert.deepEqual(caso(leeme,{BASE:'otra'}),TODO)
  assert.deepEqual(caso(leeme,{BASE:''}),TODO)
  assert.deepEqual(caso(leeme,{EVENTO:'workflow_dispatch'}),TODO)
  assert.deepEqual(caso(leeme,{EVENTO:'push'}),TODO)
  // El clasificador falla: HEAD no es una mezcla, el de la base se cae, dice de más o no está.
  assert.deepEqual(caso(leeme,{},false),TODO)
  for(const roto of ["console.log('modo=corto')\nprocess.exit(1)\n","console.log('modo=corto\\nmodo=completo')\n","console.log('modo=corto ')\n",'']) {
    git('checkout','-q','main')
    if(roto) writeFileSync(join(repo,'scripts/clasificar.mjs'),roto)
    else rmSync(join(repo,'scripts/clasificar.mjs'))
    git('add','-A')
    git('commit','-q','--no-verify','-m','base con otro clasificador')
    assert.deepEqual(caso(leeme),TODO,roto)
  }
})
