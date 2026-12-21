const { test } = require('node:test')
const assert = require('node:assert/strict')
const { party } = require('./economyBrowser.cjs')
process.env.A09_PREVIEW='1'

test('porta durante o voo: nuvem do lado do lançamento e barreira no convite comum',async t=>{
    const [p,q]=await party(t,'door',true,'maricuri','vania')
    const id=await p.evaluate(async()=>{
        const {EventBus}=await import('/src/game/tools/EventBus.ts')
        window.run=action=>EventBus.emit('party-preview',action)
        run('corridor')
        run('door')
        return s.geometry.doors.findIndex(d=>!d.available()&&!d.bounds.gate)
    })
    assert.ok(id>=0)
    for(const page of [p,q])await page.waitForFunction(i=>s.geometry.doors[i].open,id)
    await p.evaluate(i=>{
        const d=s.geometry.doors[i].bounds
        const x=d.x+d.width/2,y=d.y+d.height/2
        const dx=d.width===64?Math.sign(h.x-x):0,dy=dx?0:Math.sign(h.y-y)
        window.victims=s.enemyTeam.getChildren().filter(u=>u.active).slice(0,2)
        for(const [j,u] of victims.entries()){
            const offset=j?-65:65
            u.teleportTo(x+dx*offset,y+dy*offset)
            u.health=u.maxHealth=10000
            u.control.decide=()=>u.stopMoving()
            u.stopMoving()
        }
        for(const {unit} of s.party) unit.startAttack=()=>{}
        const far=victims[1]
        const origin={x:x+dx*105,y:y+dy*105}
        if(!h.control.clearLine(origin,far))throw Error('trajetória inicial bloqueada')
        h.throwFlask({x:far.x,y:far.y},h.constructor.castFlaskConfig,h.buildCastCloudConfig(1),origin)
        run('door')
        if(s.geometry.doors[i].open)throw Error('porta ocupada')
    },id)
    await q.waitForFunction(i=>{
        const door=s.geometry.doors[i]
        return !door.open && s.geometry.walls.includes(door.bounds)
    },id,{timeout:5000})
    await p.waitForFunction(()=>victims[0].health<10000,null,{timeout:7000})
    assert.equal(await p.evaluate(()=>victims[1].health),10000)
})
