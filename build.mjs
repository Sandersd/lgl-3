import {cpSync, existsSync, lstatSync, readFileSync, rmSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {strict as assert} from 'node:assert'
import {resolve} from 'node:path'
const here=fileURLToPath(new URL('.',import.meta.url))
const site=resolve(here,'site')
const output=resolve(here,'dist')
assert.equal(readFileSync(resolve(site,'CNAME'),'utf8').trim(),'looksgoodlabs.com')
assert.equal(readFileSync(resolve(here,'CNAME'),'utf8').trim(),'looksgoodlabs.com')
assert(existsSync(resolve(site,'index.html'))&&existsSync(resolve(site,'.nojekyll')))
if(existsSync(output)){
  assert(lstatSync(output).isDirectory(),'Expected a build directory')
  rmSync(output,{recursive:true})
}
cpSync(site,output,{recursive:true})
