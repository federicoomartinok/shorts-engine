import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import test from 'node:test'

function readSkill(path) {
  const text = readFileSync(new URL(path, import.meta.url), 'utf8').replaceAll('\r\n', '\n')
  const [, header, body] = text.split(/^---$/m)
  assert.ok(header && body, path)
  const field = key => {
    const value = header.match(new RegExp('^' + key + ': (.+)$', 'm'))?.[1]
    assert.ok(value, path + ' ' + key)
    return value
  }
  return { name: field('name'), description: field('description'), body }
}

for (const entry of readdirSync(new URL('../.agents/skills/', import.meta.url), { withFileTypes: true })) {
  if (!entry.isDirectory()) continue
  test('Claude points to the shared skill ' + entry.name, () => {
    const file = 'skills/' + entry.name + '/SKILL.md'
    const source = readSkill('../.agents/' + file)
    const pointer = readSkill('../.claude/' + file)
    assert.equal(pointer.name, source.name, 'name')
    assert.equal(pointer.description, source.description, 'description')
    assert.ok(pointer.body.includes('(../../../.agents/' + file + ')'), 'link')
  })
}

const carpetas = base => readdirSync(new URL(base, import.meta.url), { withFileTypes: true })
  .filter(entry => entry.isDirectory()).map(entry => entry.name).sort()

test('every Claude pointer has a shared skill', () => {
  assert.deepEqual(carpetas('../.claude/skills/'), carpetas('../.agents/skills/'))
})
