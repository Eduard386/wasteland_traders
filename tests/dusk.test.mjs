import test from 'node:test'
import assert from 'node:assert/strict'
import {start,choose,scenes,outcome} from '../public/dusk.js'
const run=(mode,...steps)=>steps.reduce((s,i)=>choose(JSON.parse(JSON.stringify(s)),i),start(mode))
test('Dusk scenes have valid destinations and named choices',()=>{
  for(const scene of Object.values(scenes))for(const [label,to] of scene.slice(3))assert.ok(label&&scenes[to])
})
test('receiver choices preserve consequences through reload and a missed signal',()=>{
  const privateRun=run('signal',1,0,0,0,0,1,1,0,0,1,0,0)
  assert.equal(privateRun.at,'report')
  assert.equal(privateRun.parts,0)
  assert.match(outcome(privateRun),/whispers/)
  const loan=run('signal',0,0,1,0,0,1,0,0,0,0)
  assert.equal(loan.parts,2)
  assert.match(outcome(loan),/relieved/)
})
test('rescue route, fuel reserve, unloading exactly once and abort',()=>{
  for(const route of [0,1]){
    const good=route?'med':'parts'
    const safe=run('rescue',route,route,0)
    assert.equal(safe[good],0)
    assert.equal(safe.fuel,1)
    assert.equal(choose(safe,0),safe)
    const retry=run('rescue',route,1-route,0,1)
    assert.equal(retry[good],0)
    assert.equal(retry.fuel,1)
    const abort=run('rescue',route,1-route,1)
    assert.equal(abort[good],2)
    assert.equal(abort.at,'abort')
  }
})
