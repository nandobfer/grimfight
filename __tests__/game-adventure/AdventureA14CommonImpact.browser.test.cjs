const test = require('node:test')
const assert = require('node:assert/strict')
const {party,wait} = require('./economyBrowser.cjs')

test('Dragonete: só o sopro confirmado rompe nos dois clientes', async t => {
    Object.assign(process.env,{DUNGEON_THEME:'Covil do Dragão',DUNGEON_SIZE:'Pequena',DUNGEON_SEED:'186',LOCAL_SIGNAL:'1',EXPEDITION_PREVIEW:'1'})
    const pages=await party(t,'sopro',true,'Maximus','Frank')
    const [host,guest]=pages
    for(const p of pages)await p.evaluate(()=>{
        window.drake=s.enemyTeam.getChildren().find(u=>u.name==='drake' && u.id!=='king')
        if(!drake)throw Error('Missing drake')
        window.bursts=[]
        window.warnings=[]
        s.events.on('render',()=>{
            const fx=s.expedition.commonEffects.get(drake)?.fx
            if(!fx?.images.some(i=>i.visible&&i.alpha>0&&i.displayList))return
            const w=fx.impact??drake.control.warning
            if(!w)return
            const seen=fx.presenting?bursts:warnings
            if(seen.at(-1)?.sequence!==w.commonSequence)seen.push({actor:drake.id,sequence:w.commonSequence,origin:w.origin,points:w.points,angle:w.angle,radius:w.radius})
        })
    })
    // Isolate one caster from patrol and steering. Keep the real ability clock, resolution and transport.
    await host.evaluate(()=>{
        drake.teleportTo(h.x+130,h.y)
        drake.stopMoving()
        window.casting=false
        drake.control.decide=()=>{
            const a=drake.control.ability
            if(casting||a.warning)a.step(s.combatClock.nowMs,true,130,h,[h],false)
            window.casting=false
        }
    })
    await wait(guest,()=>drake.visible)
    await host.evaluate(()=>{window.casting=true})
    await wait(guest,()=>warnings.length===1)
    await host.evaluate(()=>drake.emit('frozen'))
    for(const p of pages){
        await wait(p,()=>!drake.control.warning&&!s.expedition.commonEffects.has(drake))
        assert.deepEqual(await p.evaluate(()=>bursts),[])
    }
    await guest.evaluate(()=>{
        const visible=s.replication.visible.bind(s.replication)
        const receive=s.expedition.applyCommonImpact.bind(s.expedition)
        window.hiddenFrames=0
        window.hiddenBursts=0
        s.replication.visible=u=>u===drake && (warnings.length===2 && !window.confirmed || hiddenFrames>0 || window.holdFog) ? false : visible(u)
        s.expedition.applyCommonImpact=data=>{
            if(data.actor===drake.id){
                window.confirmed={visible:drake.visible,sequence:data.strike.commonSequence}
                window.replay=()=>receive({...data,strike:{...data.strike,commonSequence:3}})
                window.hiddenFrames=2
                receive(data)
            }
            receive(data)
        }
        s.events.on('render',()=>{
            if(hiddenFrames>0){
                if(drake.visible || bursts.length)window.hiddenBursts++
                window.hiddenFrames--
            }
        })
    })
    await host.evaluate(()=>{window.casting=true})
    for(const p of pages)await wait(p,()=>bursts.length>0 && !s.expedition.commonEffects.has(drake))
    assert.deepEqual(await guest.evaluate(()=>[confirmed,hiddenFrames,hiddenBursts]),[{visible:false,sequence:2},0,0])
    const trace=await host.evaluate(()=>({warnings,bursts}))
    assert.equal(trace.warnings.length,2)
    assert.deepEqual(trace.bursts,[trace.warnings[1]])
    assert.deepEqual(await guest.evaluate(()=>({warnings,bursts})),trace)
    await guest.evaluate(()=>{window.holdFog=true})
    await wait(guest,()=>!drake.visible)
    await guest.evaluate(()=>{
        replay()
        if(!s.expedition.pendingImpacts.has(drake))throw Error('Expected pending impact')
    })
    await wait(guest,()=>!s.expedition.pendingImpacts.has(drake))
    await guest.evaluate(()=>{window.holdFog=false;replay()})
    await wait(guest,()=>drake.visible)
    assert.deepEqual(await guest.evaluate(()=>bursts),trace.bursts)
    t.diagnostic(JSON.stringify(trace))
})
