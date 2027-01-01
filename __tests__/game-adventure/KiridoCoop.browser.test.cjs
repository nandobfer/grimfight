const {test}=require('node:test')
const assert=require('node:assert/strict')
const {party}=require('./economyBrowser.cjs')
process.env.A08_PREVIEW='1'
test('guest sees both blades, dodge and double parry without local dice',async t=>{
    const [a,b]=await party(t,'kirido',true,'Maximus','Kirido')
    for(const p of [a,b])await p.evaluate(()=>{
        window.u=s.playerTeam.getChildren().find(x=>x.name==='kirido')
        window.seen=new Set();window.rolls=0
        const add=s.add.sprite.bind(s.add)
        s.add.sprite=(x,y,key,...args)=>{if(key.startsWith('fx-kirido-'))seen.add(key);return add(x,y,key,...args)}
        u.rollDestiny=(d,n)=>{window.rolls++;return d===10?(rolls===1?10:9):n===2?7:3}
        s.events.on('postupdate',()=>seen.add(u.texture.key))
    })
    await a.evaluate(()=>{
        const e=s.enemyTeam.getChildren().find(c=>c.active)
        e.health=e.maxHealth=100000
        s.formation.configure('fight');u.teleportTo(e.x+32,e.y);u.health=u.maxHealth=10000
        s.time.delayedCall(500,()=>u.gainMana(u.maxMana))
        u.once('cast',()=>{for(const delay of [200,450,650])s.time.delayedCall(delay,()=>e.onAttackLand('normal',u,10))})
    })
    await b.waitForFunction(()=>seen.has('kirido_dual') && seen.has('fx-kirido-aurora-slash'))
    await a.evaluate(()=>s.replication.snapshot(true))
    await b.waitForFunction(()=>u.texture.key==='kirido')
    const results=await Promise.all([a,b].map(p=>p.evaluate(()=>({keys:[...seen],rolls}))))
    console.log(results)
    assert.equal(results[1].rolls,0)
    for(const {keys} of results)for(const k of ['awakening','dodge','dual-parry','eclipse-slash','aurora-slash'])assert.ok(keys.includes('fx-kirido-'+k),k)
})
