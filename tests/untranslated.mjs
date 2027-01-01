// For the tests of the English entry.
// Goes over a result of the engine with the lists, and gives what they do not have.
const SAME=new Set(['id','anim','clip','x','y','normal'])
export function compare(value,shape,path,missing,seen) {
  if (typeof shape==='function') shape=shape(value)
  if (value===null || value===undefined || shape?.convert) return
  if (shape?.values) {
    if (typeof value==='string' && !SAME.has(value) && !Object.values(shape.values).includes(value)) missing.add(path+'='+value)
    return
  }
  if (typeof value!=='object') return
  if (Array.isArray(value)) {
    if (value.every(v=>typeof v!=='object' || v===null)) return
    if (!shape?.items) missing.add(path)
    else for (const v of value) compare(v,shape.items,path,missing,seen)
    return
  }
  if (!shape) {
    if (!Object.keys(value).every(k=>SAME.has(k))) missing.add(path)
    return
  }
  for (const [key,v] of Object.entries(value)) {
    const inner=shape.each ?? (Object.hasOwn(shape.inside??{},key) ? shape.inside[key] : undefined)
    if (!shape.each) {
      if (key!==shape.without && !SAME.has(key) && !Object.values(shape.names).includes(key)) missing.add(path+'/'+key)
      seen.add(path+'/'+key)
    }
    compare(v,inner,path+'/'+(shape.each ? '*' : key),missing,seen)
  }
}
// For results(): all the animations are the engine's.
export const builtIn=()=>true
