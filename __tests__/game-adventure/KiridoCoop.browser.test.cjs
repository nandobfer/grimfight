const {test}=require('node:test')
const assert=require('node:assert/strict')
const {party}=require('./economyBrowser.cjs')
process.env.A08_PREVIEW='1'
test('guest sees both blades, dodge and double parry without local dice',async t=>{
    const [a,b]=await party(t,'kirido',true,'Maximus','Kirido')
    for(const p of [a,b])await p.evaluate(()=>{
        window.u=s.playerTeam.getChildren().find(x=>x.name==='kirido')
        window.seen=new Set();window.rolls=0;window.counts={}
        const add=s.add.sprite.bind(s.add)
        s.add.sprite=(x,y,key,...args)=>{
            if(key.startsWith('fx-kirido-')){
                seen.add(key)
                counts[key]=(counts[key]??0)+1
            }
            return add(x,y,key,...args)
        }
        u.rollDestiny=(d,n)=>{window.rolls++;return d===10?(rolls===1?10:9):n===2?7:3}
        s.events.on('postupdate',()=>seen.add(u.texture.key))
    })
    await b.evaluate(()=>{
        // Lose the initial event at the same readiness gate used on disconnect.
        const r=s.replication,receive=r.session.onPacket
        window.drawFrames=[]
        const add=s.add.sprite.bind(s.add)
        s.add.sprite=(...args)=>{
            const sprite=add(...args)
            if(args[2]==='kirido')sprite.once('animationstart',(anim,frame)=>{
                if(anim.key.includes('-casting-')){
                    drawFrames.push(frame.index)
                    window.draw=sprite
                }
            })
            return sprite
        }
        r.session.onPacket=(id,msg,fast)=>{
            if(msg.kind==='combat' && msg.data.outcome?.gesture==='awakening'){
                window.lostDraw=msg.data
                r.ready=false
            }
            if(msg.kind==='frame' && msg.data.full && window.lostDraw && !r.ready){
                window.beforeSync=counts['fx-kirido-awakening']??0
                window.phase=msg.data.blades?.flatMap(([,b])=>b.active).find(p=>p.cue.gesture==='awakening')?.pose
            }else if(msg.kind==='frame' && msg.data.full && window.draw?.active && !window.finishedLocally){
                // Advance only the guest while the host is still on the same frame.
                for(let i=0;i<10 && draw.active;i++)draw.anims.update(0,40)
                window.finishedLocally=!draw.active && u.alpha>0
                r.ready=false
            }
            receive(id,msg,fast)
        }
    })
    await a.evaluate(()=>{
        const e=s.enemyTeam.getChildren().find(c=>c.active)
        window.impacts={}
        s.events.on('adventure-result',(actor,cue)=>{
            if(actor!==u || cue.kind!=='blade')return
            const key='fx-kirido-'+cue.gesture
            impacts[key]=(impacts[key]??0)+1
            if(cue.gesture==='awakening')s.time.delayedCall(120,()=>{
                s.replication.receive('host',{kind:'sync',data:undefined},false)
                s.replication.snapshot(true)
            })
            if(cue.gesture==='aurora-slash')u.attackLocked=true
        })
        e.health=e.maxHealth=100000
        s.formation.configure('fight');u.teleportTo(e.x+32,e.y);u.health=u.maxHealth=10000
        s.time.delayedCall(500,()=>u.gainMana(u.maxMana))
        u.once('cast',()=>{for(const delay of [200,450,650])s.time.delayedCall(delay,()=>e.onAttackLand('normal',u,10))})
    })
    await b.waitForFunction(()=>seen.has('kirido_dual') && seen.has('fx-kirido-aurora-slash'))
    const sync=await b.evaluate(()=>({before:window.beforeSync,phase:window.phase,frames:drawFrames,waves:counts['fx-kirido-awakening']}))
    console.log(sync)
    assert.equal(sync.before,0)
    assert.ok(sync.phase>1)
    assert.equal(await b.evaluate(()=>window.finishedLocally),true)
    assert.deepEqual(sync.frames,[sync.phase,sync.phase])
    assert.equal(sync.waves,1)
    await a.evaluate(()=>s.replication.snapshot(true))
    await b.waitForFunction(()=>u.texture.key==='kirido')
    const results=await Promise.all([a,b].map(p=>p.evaluate(()=>({keys:[...seen],rolls,counts}))))
    const impacts=await a.evaluate(()=>window.impacts)
    for(const key of ['fx-kirido-eclipse-slash','fx-kirido-aurora-slash']){
        assert.ok(impacts[key]>0)
        for(const result of results)assert.equal(result.counts[key],impacts[key],key)
    }
    console.log(results)
    assert.equal(results[1].rolls,0)
    for(const {keys} of results)for(const k of ['awakening','dodge','dual-parry','eclipse-slash','aurora-slash'])assert.ok(keys.includes('fx-kirido-'+k),k)
})
