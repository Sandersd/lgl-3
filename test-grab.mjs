// Run: node --test test-grab.mjs
// Stroke timestamps are milliseconds. Integration steps are seconds.
import test from 'node:test'
import assert from 'node:assert/strict'
import {Jelly, feels} from './dist/spring.js'

const directions = Array.from({length:8}, (_,i) => {
  const a = i * Math.PI / 4
  return [Math.cos(a), Math.sin(a)]
})
const axis = [0,1]
const startY = center => center ? 0 : .79
const displacement = (springs,[x,y],key='x') => x*springs[0][key]+y*springs[1][key]

function advance(toy, ms, hz=100) {
  const frames = Math.ceil(ms*hz/1000)
  for (let i=0; i<frames; ++i) {
    toy.step(ms/(frames*1000))
    assert.ok(Number.isFinite(toy.motion))
  }
}

function rest(toy, hz) {
  assert.equal(toy.active, null)
  advance(toy, 3400, hz)
  assert.ok(toy.motion < 1e-4, 'below the redraw threshold at rest')
}

function pull(feel, center, compact, [x,y], hz) {
  const toy = new Jelly()
  toy.feel = feel
  const y0 = startY(center)
  if (compact === undefined) toy.grab(0,y0,0,axis,center)
  else toy.grab(0,y0,0,axis,center,compact)
  const steps = Math.ceil(160*hz/1000)
  for (let i=1; i<=steps; ++i) {
    const f = i/steps
    toy.move(1.55*x*f, y0+1.55*y*f, 160*f)
    toy.step(.16/steps)
  }
  advance(toy,120,hz)
  return toy
}

// Captured before compact mode. These are outward, straight-up drags at
// 100 Hz: held tip, held body, then tip and body 160 ms after release.
const desktop = {
  Chrome: {
    center: [.74960124,.66528459,-.06752273,.10885342],
    edge:   [.99103179,.22018211,-.08927036,.03642664]
  },
  Bubblegum: {
    center: [.96678476,.85062713,.24781853,.42349090],
    edge:   [1.24795057,.18490455,.31989052,.09501181]
  },
  Lemon: {
    center: [.66394447,.58503697,-.25319743,-.11447304],
    edge:   [.89428361,.25109783,-.34103803,-.04919678]
  }
}

for (const feel of feels) {
  test(feel.name + ' preserves existing desktop range and recoil', () => {
    for (const center of [false,true]) for (const compact of [undefined,false]) {
      const toy = pull(feel,center,compact,axis,100)
      const actual = [toy.tip[1].x,toy.body[1].x]
      toy.drop(280)
      advance(toy,160)
      actual.push(toy.tip[1].x,toy.body[1].x)
      const expected = desktop[feel.name][center?'center':'edge']
      for (let i=0; i<4; ++i) assert.ok(Math.abs(actual[i]-expected[i]) < 1e-6)
      rest(toy,100)
    }
  })

  test(feel.name + ' compact keeps short pulls direct and softens long pulls', () => {
    const toy = new Jelly()
    toy.feel = feel
    toy.grab(0,0,0,axis,true,true)
    let previous = 0
    for (const distance of [.45,.9,1.5,2.5,5]) {
      toy.move(0,distance,distance*1000)
      advance(toy,500)
      const y = toy.body[1].x
      assert.ok(y > previous, 'resistance stays progressive')
      if (distance === .45) assert.ok(Math.abs(y-distance) < .013, 'no initial dead zone')
      if (distance === 5) assert.ok(y > 1.8 && y < 2.06, 'keep long drags close to home')
      previous = y
    }
  })

  test(feel.name + ' compact pulls in eight directions from face and rim', t => {
    for (const center of [true,false]) {
      let minTravel = Infinity
      for (const hz of [30,60,120]) for (const dir of directions) {
        const toy = pull(feel,center,true,dir,hz)
        const forward = displacement(toy.tip,dir)
        const sideways = displacement(toy.tip,[-dir[1],dir[0]])
        const follow = displacement(toy.body,dir)
        minTravel = Math.min(minTravel,forward)
        assert.ok(forward >= 1.24, JSON.stringify({center,hz,dir,forward}))
        assert.ok(Math.abs(sideways) < .01, 'tip tracks the drag axis')
        assert.ok(follow > 0, 'whole body follows the pull')
        toy.drop(280)
        assert.ok(Math.abs(displacement(toy.tip,dir,'v')) < .01, 'a pause removes fling')
        advance(toy,160,hz)
        assert.ok(displacement(toy.tip,dir) < forward*.6, 'released spring retracts')
        rest(toy,hz)
      }
      t.diagnostic((center?'face':'rim')+': minimum travel '+minTravel.toFixed(3))
    }
  })

  test(feel.name + ' compact tap bounces, flick follows the final direction', () => {
    for (const center of [true,false]) {
      const toy = new Jelly()
      toy.feel = feel
      const y0 = startY(center)
      toy.grab(0,y0,0,axis,center,true)
      toy.drop(44)
      advance(toy,35)
      assert.ok(toy.body[1].x > 0 && toy.press.x > 0)
      rest(toy,60)
      for (const [x,y] of directions) {
        toy.grab(0,y0,0,axis,center,true)
        toy.move(-.43*x,y0-.43*y,22)
        advance(toy,22)
        toy.move(.95*x,y0+.95*y,46)
        toy.drop(46)
        assert.ok(displacement(toy.tip,[x,y],'v') > 1, 'fling after reversal')
        assert.ok(toy.tip.every(v => Math.abs(v.v) <= 8), 'bounded kick')
        advance(toy,15)
        const body = toy.body.map(s => [s.x,s.v])
        toy.grab(0,y0,61,axis,center,true)
        assert.deepEqual(toy.body.map(s => [s.x,s.v]),body,'re-grab retains existing momentum')
        toy.move(-.31*x,y0-.31*y,90)
        advance(toy,29)
        const before = toy.tip.map(s => [s.x,s.v])
        toy.drop(90,true)
        assert.deepEqual(toy.tip.map(s => [s.x,s.v]),before,'cancellation adds no kick')
        rest(toy,60)
      }
    }
  })
}
