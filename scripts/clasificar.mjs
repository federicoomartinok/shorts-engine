// Decide si un PR cambia solo documentos. Lee de la entrada los nombres
// separados por NUL. CI ejecuta la copia de la rama base: este archivo no puede
// importar otros.

// Lista cerrada: lo que no esté acá corre todas las pruebas. Son documentos que
// el motor no lee: la guía, las reglas para personas y agentes, y las skills.
// No viajan en el paquete, salvo README.md, que npm incluye siempre.
export const DOCUMENTOS=[
  '.agents/skills/test-design/SKILL.md','.agents/skills/verify/SKILL.md',
  '.claude/skills/test-design/SKILL.md','.claude/skills/verify/SKILL.md','.github/pull_request_template.md',
  'AGENTS.md','CHANGELOG.md','CLAUDE.md','CONTRIBUTING.md','README.md','REVIEW.md','SECURITY.md',
  'VERIFICACION.md','VERIFICATION.md',
  'docs/about.md','docs/checks-before-a-render.md','docs/compatibility.md',
  'docs/english-names.md','docs/error-codes.md','docs/from-code.md',
  'docs/how-a-render-works.md','docs/how-changes-are-made.md','docs/install-and-run.md',
  'docs/making-a-video.md','docs/name-tables.md','docs/script-format.md','docs/your-own-project.md'
]

// Los demás .md versionados, con el motivo por el que corren todo. Un .md nuevo
// va a una de las dos listas: tests/clasificar.test.mjs falla si no está en ninguna.
export const EXCLUIDOS={
  'ERRORS.md':'It is in the package, and tests/errores.test.mjs compares it with the errors of the engine.',
  'THIRD_PARTY_NOTICES.md':'It is in the package, with the licenses.'
}

// Las pruebas que leen esos documentos corren también en el camino corto.
export const PRUEBAS=['tests/clasificar.test.mjs','tests/control.test.mjs',
  'tests/english-docs.test.mjs','tests/english-docs-render.test.mjs','tests/paquete-instalado.test.mjs','tests/skills.test.mjs']

export const modo=archivos=>archivos.length && archivos.every(a=>DOCUMENTOS.includes(a)) ? 'corto' : 'completo'

if(process.argv[2]==='pruebas') console.log(PRUEBAS.join('\n'))
else if(process.argv[2]==='modo') {
  let entrada=''
  for await(const parte of process.stdin.setEncoding('utf8')) entrada+=parte
  console.log('modo='+modo(entrada.split('\0').filter(Boolean)))
}
