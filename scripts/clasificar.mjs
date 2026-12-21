// Decide si un PR cambia solo documentos. Lee de la entrada los nombres
// separados por NUL. CI ejecuta la copia de la rama base: este archivo no puede
// importar otros.

// Lista cerrada: lo que no esté acá corre todas las pruebas. ERRORS.md, LICENSE,
// NOTICE y THIRD_PARTY_NOTICES.md quedan afuera porque viajan en el paquete.
export const DOCUMENTOS=[
  'CHANGELOG.md','CONTRIBUTING.md','README.md','SECURITY.md','VERIFICACION.md',
  'docs/about.md','docs/checks-before-a-render.md','docs/compatibility.md','docs/from-code.md',
  'docs/how-a-render-works.md','docs/how-changes-are-made.md','docs/install-and-run.md',
  'docs/making-a-video.md','docs/script-format.md','docs/your-own-project.md'
]

// Las pruebas que leen esos documentos corren también en el camino corto.
export const PRUEBAS=['tests/clasificar.test.mjs','tests/control.test.mjs','tests/paquete-instalado.test.mjs']

export const modo=archivos=>archivos.length && archivos.every(a=>DOCUMENTOS.includes(a)) ? 'corto' : 'completo'

if(process.argv[2]==='pruebas') console.log(PRUEBAS.join('\n'))
else if(process.argv[2]==='modo') {
  let entrada=''
  for await(const parte of process.stdin.setEncoding('utf8')) entrada+=parte
  console.log('modo='+modo(entrada.split('\0').filter(Boolean)))
}
