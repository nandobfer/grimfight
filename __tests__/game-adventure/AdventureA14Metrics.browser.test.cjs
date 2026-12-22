const test = require('node:test')
const assert = require('node:assert/strict')
const {party, shot, wait, click}=require('./economyBrowser.cjs')
process.env.DUNGEON_SIZE='Pequena'
process.env.EXPEDITION_PREVIEW='1'
async function sample(){
    const timings=[]
    const start=performance.now()
    let previous=start
    const phase=s.expedition.flow.phase
    for(let i=0;i<130;i++){
        await new Promise(resolve=>requestAnimationFrame(resolve))
        if(s.expedition.flow.phase!==phase)break
        const now=performance.now()
        if(i>=10) timings.push(now-previous)
        previous=now
        if(timings.length>=12 && now-start>20000)break
    }
    timings.sort((a,b)=>a-b)
    const ms=timings.reduce((a,b)=>a+b)/timings.length
    const pct=p=>timings[Math.ceil(p*timings.length)-1]
    return {phase,count:timings.length,fps:1000/ms,ms,p95:pct(.95),p99:pct(.99),objects:s.children.length,renderer:s.game.renderer.type}
}
for(const [theme,seed] of [['Covil do Dragão','108'],['Covil do Dragão','133'],['Masmorra','42']]) test(theme+seed,async t=>{
    process.env.DUNGEON_THEME=theme
    process.env.DUNGEON_SEED=seed
    const [p]=await party(t,seed,false,'Maximus')
    const entrance=await p.evaluate(sample)
    await click(p,/Grupo completo/i)
    await click(p,/Antessala/i)
    await wait(p,()=>s.geometry.interaction.near?.bounds.gate)
    await p.keyboard.press('e')
    await click(p,'Enfrentar')
    await p.waitForFunction(()=>s.expedition.boss.strike,null,{timeout:180000})
    if(seed!=='42') assert.equal(await p.evaluate(()=>s.expedition.ruler.name),'elder_dragon')
    const battle=await p.evaluate(sample)
    t.diagnostic(JSON.stringify({theme,seed,entrance,battle}))
    assert.equal(battle.phase,'battle')
    assert.ok(entrance.count>0 && battle.count>0)
    await shot(p,seed+'-combate')
})
