const test = require('node:test')
const assert = require('node:assert/strict')
const { party, wait, click, shot } = require('./economyBrowser.cjs')

process.env.DUNGEON_SIZE = 'Pequena'
process.env.EXPEDITION_PREVIEW = '1'
for (const [label, seed, name, preparation,kind=1] of process.env.A14 ? [['Covil do Dragão','108','elder_dragon',null,Number(process.env.STRIKE??1)],['Covil do Dragão','133','elder_dragon',null,0]] : [['Trono Infernal', '415', 'archdemon'], ['Necrópole', '20', 'lich'],
    ['Templo Celestial','1483','seraph','aegis'],['Vazio Abissal','1327','devourer','gravity']]) {
    test(`${label}: retomar a preparação do chefe`, async t => {
        process.env.DUNGEON_THEME = label
        process.env.DUNGEON_SEED = seed
        const [p] = await party(t, process.env.A14?`${seed}-${kind}`:name, false, 'Maximus')
        await click(p, /Grupo completo/i)
        await click(p, /Equipamentos/i)
        await click(p, /Antessala/i)
        await wait(p, () => s.geometry.interaction.near?.bounds.gate)
        await p.keyboard.press('e')
        await click(p, 'Enfrentar')
        await wait(p, ([prep,k]) => prep ? s.expedition.boss.strike?.preparation===prep : s.expedition.boss.strike?.kind===k, [preparation,kind])
        const state = () => {
            const { boss, ruler, group, plan } = s.expedition
            const held=boss.strike
            return { plan, kind: held?.kind, name: ruler.name, guards: group.minions.filter(u=>u.active).map(u=>u.id),
                preparation:held?.preparation,aegis:held?.aegis, remaining:held?.remaining, points:held?.points, angle:held?.angle }
        }
        await p.evaluate(() => {
            s.autosave.request()
            if (!s.autosave.flush()) throw Error('Falha ao salvar em combate')
            s.scene.pause()
        })
        const before = await p.evaluate(state)
        assert.equal(before.name, name)
        if(preparation) assert.equal(before.preparation,preparation)
        else assert.equal(before.kind, kind)
        if (name === 'lich') assert.ok(before.guards.length)
        await p.reload({waitUntil:'domcontentloaded'})
        await p.evaluate(async () => {
            const {EventBus} = await import('/src/game/tools/EventBus.ts')
            EventBus.on('game-ready', scene => {window.s = scene; scene.scene.pause()})
        })
        for (const label of ['Jogar','Aventura',/Continuar sozinho/i]) await click(p,label)
        await wait(p, () => window.s?.expedition?.phase === 'battle')
        assert.deepEqual(await p.evaluate(state), before)
        await shot(p, name+'-'+seed+'-'+kind+'-retomado')
        if(process.env.A14) {
            const key=await p.evaluate(async()=>{
                const {hit,clearance}=await import('/src/game/systems/Adventure/Expedition/AdventureStrike.ts')
                const {bodyExtentsOf}=await import('/src/game/systems/Movement/ArenaBounds.ts')
                const e=s.expedition, boss=e.boss, w=boss.strike, hero=s.hero
                const victim=[...s.formation.npc.values()].map(n=>n.unit).find(u=>u.active&&!u.shield&&!u.isInvulnerable)
                const cells=[]
                for(let x=e.center.x-200;x<=e.center.x+200;x+=8)for(let y=e.center.y-200;y<=e.center.y+200;y+=8){
                    const p={x,y}
                    if(hit(w,p)&&s.nav.clear(p,p,bodyExtentsOf(hero))&&Math.hypot(x-e.ruler.x,y-e.ruler.y)>55)cells.push(p)
                }
                const inside=cells.sort((a,b)=>clearance(w,a)-clearance(w,b))[0]
                // Diagnostic placement only. Movement out of the area must happen via input.
                victim.teleportTo(inside.x,inside.y)
                victim.control.decide=()=>victim.stopMoving()
                victim.stopMoving()
                let key
                for(const [k,dx,dy] of [['a',-1,0],['d',1,0],['w',0,-1],['s',0,1]]){
                    const p=cells.find(p=>Math.hypot(p.x-inside.x,p.y-inside.y)>55 &&
                        !hit(w,{x:p.x+dx*12,y:p.y+dy*12})&&s.nav.clear(p,{x:p.x+dx*80,y:p.y+dy*80},bodyExtentsOf(hero)))
                    if(p){hero.teleportTo(p.x,p.y);key=k;break}
                }
                if(!key||!hit(w,hero))throw Error('Sem ponto de saída')
                const tick=boss.tick.bind(boss)
                boss.tick=(...args)=>{
                    const hp=victim.health, safe=hero.health, old=new Set(s.children.list.filter(o=>o.front&&o.visible))
                    tick(...args)
                    if(boss.strike===w)return
                    boss.tick=tick
                    const loss=hp-victim.health
                    const text=s.children.list.some(o=>o.front&&o.visible&&!old.has(o)&&Math.abs(o.x-victim.x)<=3&&o.front.text===String(Math.round(loss)))
                    const result={loss,text,inside:hit(w,victim),escaped:!hit(w,hero),escapedLoss:safe-hero.health}
                    s.events.once('render',()=>{
                        const fx=e.effects
                        window.proof={...result,rupture:fx.impact===w&&fx.images.some(i=>i.visible&&i.alpha>0&&i.displayList&&i.mask&&hit(w,i))}
                    })
                }
                return key
            })
            await p.keyboard.down(key)
            await p.evaluate(()=>s.scene.resume())
            await wait(p,()=>window.proof)
            await p.keyboard.up(key)
            const {loss,...proof}=await p.evaluate(()=>window.proof)
            t.diagnostic(JSON.stringify({seed,kind,loss,...proof}))
            assert.ok(loss>0)
            assert.deepEqual(proof,{text:true,inside:true,escaped:true,escapedLoss:0,rupture:true})
        } else {
            await p.evaluate(() => s.scene.resume())
        }
        await wait(p, kind => s.expedition.boss.strike?.kind !== kind,before.kind)
        assert.notEqual(await p.evaluate(() => s.expedition.phase), 'lost')
    })
}
