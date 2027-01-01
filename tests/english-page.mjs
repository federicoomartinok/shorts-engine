// The example of docs/english-names.md, as it is on the page.
import assert from 'node:assert/strict'
import { mkdirSync,readFileSync,writeFileSync } from 'node:fs'
import { dirname,join } from 'node:path'

const read=name=>readFileSync(new URL('../docs/'+name,import.meta.url),'utf8').replaceAll('\r\n','\n')
export const page=read('english-names.md')

// The files that a page gives as `folder/file.json`, as [path, text].
export const filesOf=(text,folder)=>[...text.matchAll(/`([\w-]+\/\w+\.json)`[^\n`]*\n\n```json\n([\s\S]*?)```/g)]
  .map(m=>[m[1],m[2]]).filter(([path])=>path.startsWith(folder+'/'))
export const example=filesOf(page,'first-video')
export const oldExample=filesOf(read('your-own-project.md'),'my-video')
export const program=/```js\n([\s\S]*?)```/.exec(page)?.[1]

export function copy(base,files) {
  assert.equal(files.length,2)
  for (const [path,text] of files) {
    mkdirSync(dirname(join(base,path)),{recursive:true})
    writeFileSync(join(base,path),text)
  }
}
