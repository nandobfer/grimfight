const test = require('node:test')
const assert = require('node:assert/strict')
const { party, shot, wait, click } = require('./economyBrowser.cjs')

process.env.DUNGEON_SIZE = 'Pequena'
process.env.EXPEDITION_PREVIEW = '1'
process.env.DUNGEON_SEED = '42'
for (const label of ['Trono Infernal', 'Necrópole', 'Masmorra','Templo Celestial','Vazio Abissal']) {
    test(label, async t => {
        process.env.DUNGEON_THEME = label
        const [p] = await party(t, label, false, 'Maximus')
        const metrics = await p.evaluate(async () => {
            const map = s.layout
            const bridge = [...map.bridges].find(i => map.free(i % map.width, Math.floor(i / map.width)))
            if (bridge !== undefined) h.teleportTo((bridge % map.width + .5)*64, (Math.floor(bridge/map.width)+.5)*64)
            const samples = []
            let last = performance.now()
            for (let i = 0; i < 70; i++) {
                await new Promise(resolve => requestAnimationFrame(resolve))
                const now = performance.now()
                if (i >= 10) samples.push(now-last)
                last = now
            }
            return {theme:s.settings.theme, webgl:!!s.game.renderer.gl, fps:60000/samples.reduce((a,b)=>a+b), p95:samples.sort((a,b)=>a-b)[56]}
        })
        t.diagnostic(JSON.stringify(metrics))
        assert.equal(metrics.webgl, !!process.env.WEBGL)
        await shot(p, metrics.theme)
        await p.evaluate(()=>{h.health=0;h.die()})
        await click(p,'Nova partida')
        await wait(p,theme=>h.active && h.health>0 && s.settings.theme===theme,metrics.theme)
    })
}
