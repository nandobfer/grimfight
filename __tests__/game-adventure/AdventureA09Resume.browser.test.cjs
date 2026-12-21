const { test } = require('node:test')
const assert = require('node:assert/strict')
const { party, click } = require('./economyBrowser.cjs')
process.env.A09_PREVIEW = '1'

for (const names of [['jadis','banguela','maricuri','rokmora','robilton','nala'],['yue','statikk','vania','reno','freud','lucio']]) {
    test('retoma ações no mesmo quadro: '+names.join(', '),async t=>{
        const [p]=await party(t,'resume-'+names[0],false,names[0])
        const before=await p.evaluate(async names=>{
            const {EventBus}=await import('/src/game/tools/EventBus.ts')
            const run=action=>EventBus.emit('party-preview',action)
            for(const name of names.slice(1))run('+'+name)
            run('fight')
            const target=s.enemyTeam.getChildren().find(u=>u.active)
            const units=[h,...[...s.formation.npc.values()].map(n=>n.unit)]
            for(const u of units){
                u.target=target
                if(u.baseMaxMana)u.castAbility()
                else u.landAttack()
            }
            s.scene.pause()
            if(!s.flushSave())throw Error(s.expedition.saveError)
            const {actors,shots}=JSON.parse(localStorage.getItem('grimfight:adventure:expedition:preview:a09')).floor
            return {actions:actors.filter(a=>names.includes(a.name)).map(a=>a.actions),shots}
        },names)
        assert.equal(before.actions.length,names.length)
        assert.ok(before.actions[0].ray||before.actions[0].storms.length)
        await p.reload()
        await p.evaluate(async names=>{
            const {EventBus}=await import('/src/game/tools/EventBus.ts')
            EventBus.once('game-ready',scene=>{
                window.s=scene
                window.h=scene.hero
                scene.scene.pause()
                if(!scene.flushSave())throw Error(scene.expedition.saveError)
                const {actors,shots}=JSON.parse(localStorage.getItem('grimfight:adventure:expedition:preview:a09')).floor
                window.after={actions:actors.filter(a=>names.includes(a.name)).map(a=>a.actions),shots}
            })
        },names)
        await click(p,'Jogar');await click(p,'Aventura');await click(p,/Continuar sozinho/i)
        await p.waitForFunction(()=>!!window.after)
        assert.deepEqual(await p.evaluate(()=>window.after),before)
        await p.evaluate(require('./a09Impacts.cjs'))
        await p.evaluate(()=>{
            // Only pending actions can supply the first contact.
            for(const u of s.playerTeam.getChildren()) { u.startAttack=()=>{}; u.castAbility=()=>false }
            s.scene.resume()
        })
        await p.waitForFunction(()=>impacts.some(i=>i.id===h.id && i.kit && i.rendered),null,{timeout:8000})
    })
}

test('a flecha desviada e sua cópia retomada atingem a mesma vítima',async t=>{
    const [p]=await party(t,'gravity',false,'vania')
    const result=await p.evaluate(async()=>{
        const {EventBus}=await import('/src/game/tools/EventBus.ts')
        const {flights,launch}=await import('/src/game/systems/Adventure/Expedition/AdventurePendingCombat.ts')
        EventBus.emit('party-preview','+robilton')
        const mage=[...s.formation.npc.values()][0].unit
        const victim=s.enemyTeam.getChildren().find(u=>u.active)
        victim.teleportTo(h.x,h.y+85)
        victim.health=victim.maxHealth=10000
        victim.setImmovable(true)
        victim.control.decide=()=>victim.stopMoving()
        mage.control.decide=()=>mage.stopMoving()
        h.target=victim
        h.landAttack()
        const original=s.projectiles.getChildren().find(o=>o.active && o.owner===h)
        original.fireAtAngle(0,h.x,h.y)
        const speed=original.body.velocity.x
        mage.pullProjectilesToBlackHole(h.x-30,h.y+30,speed*Math.SQRT2/3,1000,100)
        const saved=JSON.parse(JSON.stringify(flights(new Map([[h,'hero']]),s)))
        launch(saved,new Map([['hero',h]]))
        const shots=s.projectiles.getChildren().filter(o=>o.active && o.owner===h)
        window.contacts=[]
        for(const shot of shots){
            const hit=shot.onHit.bind(shot)
            shot.onHit=t=>{contacts.push([shot===original,t===victim]);hit(t)}
        }
        return shots.map(o=>[o.rotation,o.body.velocity.x,o.body.velocity.y])
    })
    assert.equal(result.length,2)
    assert.deepEqual(result[1],result[0])
    assert.ok(result[0][2]>0 && Math.abs(result[0][1])<1e-5)
    await p.waitForFunction(()=>contacts.length>=2,null,{timeout:5000})
    assert.deepEqual(await p.evaluate(()=>contacts.sort()),[[false,true],[true,true]])
})
