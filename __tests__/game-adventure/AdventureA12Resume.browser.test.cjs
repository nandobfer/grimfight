const test = require('node:test')
const assert = require('node:assert/strict')
const { party, wait, click, shot } = require('./economyBrowser.cjs')

process.env.DUNGEON_SIZE = 'Pequena'
process.env.EXPEDITION_PREVIEW = '1'
for (const [label, seed, name, preparation] of [['Trono Infernal', '415', 'archdemon'], ['Necrópole', '20', 'lich'],
    ['Templo Celestial','1483','seraph','aegis'],['Vazio Abissal','1327','devourer','gravity']]) {
    test(`${label}: retomar a preparação do chefe`, async t => {
        process.env.DUNGEON_THEME = label
        process.env.DUNGEON_SEED = seed
        const [p] = await party(t, name, false, 'Maximus')
        await click(p, /Grupo completo/i)
        await click(p, /Equipamentos/i)
        await click(p, /Antessala/i)
        await wait(p, () => s.geometry.interaction.near?.bounds.gate)
        await p.keyboard.press('e')
        await click(p, 'Enfrentar')
        await wait(p, prep => prep ? s.expedition.boss.strike?.preparation===prep : s.expedition.boss.strike?.kind===1, preparation)
        const state = () => {
            const { boss, ruler, group, plan } = s.expedition
            const held=boss.strike
            return { plan, kind: held?.kind, name: ruler.name, guards: group.minions.filter(u=>u.active).map(u=>u.id),
                preparation:held?.preparation,aegis:held?.aegis, remaining:held?.preparation ? held.remaining : undefined }
        }
        await p.evaluate(() => {
            s.autosave.request()
            if (!s.autosave.flush()) throw Error('Falha ao salvar em combate')
            s.scene.pause()
        })
        const before = await p.evaluate(state)
        assert.equal(before.name, name)
        if(preparation) assert.equal(before.preparation,preparation)
        else assert.equal(before.kind, 1)
        if (name === 'lich') assert.ok(before.guards.length)
        await p.reload({waitUntil:'domcontentloaded'})
        await p.evaluate(async () => {
            const {EventBus} = await import('/src/game/tools/EventBus.ts')
            EventBus.on('game-ready', scene => {window.s = scene; scene.scene.pause()})
        })
        for (const label of ['Jogar','Aventura',/Continuar sozinho/i]) await click(p,label)
        await wait(p, () => window.s?.expedition?.phase === 'battle')
        assert.deepEqual(await p.evaluate(state), before)
        await p.evaluate(() => s.scene.resume())
        await shot(p, name+'-retomado')
        await wait(p, kind => s.expedition.boss.strike?.kind !== kind,before.kind)
        assert.notEqual(await p.evaluate(() => s.expedition.phase), 'lost')
    })
}
