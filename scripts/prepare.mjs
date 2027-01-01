import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
if (existsSync('.git')) {
  const r = spawnSync('git', ['config','--local','core.hooksPath','.githooks'], {windowsHide:true})
  if (r.status !== 0) console.warn('Local hooks are not set up. Check your Git installation.')
}
