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
                scene.scene.pause()
                if(!scene.flushSave())throw Error(scene.expedition.saveError)
                const {actors,shots}=JSON.parse(localStorage.getItem('grimfight:adventure:expedition:preview:a09')).floor
                window.after={actions:actors.filter(a=>names.includes(a.name)).map(a=>a.actions),shots}
            })
        },names)
        await click(p,'Jogar');await click(p,'Aventura');await click(p,/Continuar sozinho/i)
        await p.waitForFunction(()=>!!window.after)
        assert.deepEqual(await p.evaluate(()=>window.after),before)
    })
}
