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
            // Enter the restored arena already steering out of the advertised area.
            await p.evaluate(async()=>{
                const {exits,hit}=await import('/src/game/systems/Adventure/Expedition/AdventureStrike.ts')
                const u=s.hero, w=s.expedition.boss.strike
                if(!hit(w,u))return
                const distance=p=>Math.hypot(p.x-u.x,p.y-u.y)
                const goal=exits(w,u,16).filter(p=>!hit(w,p)).sort((a,b)=>distance(a)-distance(b))[0]
                if(!goal) throw Error('Nenhuma saída')
                for(const [d,neg,pos] of [[goal.x-u.x,'A','D'],[goal.y-u.y,'W','S']])
                    if(Math.abs(d)>5)window.dispatchEvent(new KeyboardEvent('keydown',{code:'Key'+(d<0?neg:pos)}))
            })
        }
        await p.evaluate(() => s.scene.resume())
        await wait(p, kind => s.expedition.boss.strike?.kind !== kind,before.kind)
        assert.notEqual(await p.evaluate(() => s.expedition.phase), 'lost')
    })
}
