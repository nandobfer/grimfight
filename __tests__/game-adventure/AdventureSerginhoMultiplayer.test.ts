import {court} from '../support/serginho'
import {Serginho} from '../../src/game/creature/classes/Serginho'
import type {Creature} from '../../src/game/creature/Creature'
import {expect,it,vi} from 'vitest'
import {AdventureA10Events} from '../../src/game/systems/Adventure/Multiplayer/AdventureA10Events'
import * as fx from '../../src/game/fx/SerginhoFx'
import {AdventureCombatEvents} from '../../src/game/systems/Adventure/Multiplayer/AdventureCombatEvents'
import {necromancyVisuals,shadowVisuals} from '../../src/game/fx/visual/EffectVisualRegistry'
import {DeathEaterTrait} from '../../src/game/systems/Traits/DeathEaterTrait'
import {replicaAudioWindowMs} from '../../src/game/systems/Audio/AudioDirector'

function setup({scene,m,enemy}:ReturnType<typeof court>,authority:boolean){
        const active:Phaser.GameObjects.Sprite[]=[]
        const created:string[]=[]
        Object.assign(scene,{
            children:{list:[]},camera:{id:1},
            perRoundFx:{add:(s:Phaser.GameObjects.Sprite)=>active.push(s),getChildren:()=>active},
            textures:{exists:()=>true,get:()=>({has:()=>true})},
            tweens:{add:()=>({remove(){}})},
            add:{existing:vi.fn(),text:()=>new Phaser.GameObjects.Sprite(scene,0,0,'label'),
                rectangle:()=>new Phaser.GameObjects.Sprite(scene,0,0,'bar'),sprite:(x:number,y:number,key:string,frame:string)=>{
                created.push(key)
                const sprite=new Phaser.GameObjects.Sprite(scene,x,y,key,frame)
                return Object.assign(sprite,{texture:{key},frame:{name:frame},rotation:0,
                    originX:.5,originY:.5,alpha:1,active:true,visible:true,play:()=>sprite,setFrame:()=>sprite,setFlip:()=>sprite})
            }},
        })
        const send=vi.fn()
        const actors:Creature[]=[m,enemy]
        const combat=new AdventureCombatEvents(scene,{host:authority,send} as never,actors,new Map(),vi.fn())
        return {combat,special:new AdventureA10Events(scene,actors),created,active,send,actors}
}

it.each(['enemy','ally','expired'])('resolves a missing Slime half index after the extraction arrives: %s',kind=>{
    const host=court(),guest=court()
    const half=host.foe('slime')
    const replica=kind==='ally'?guest.m:guest.foe('slime')
    const sender=setup(host,true),receiver=setup(guest,false)
    const show=vi.spyOn(fx,'shadowFx').mockReturnValue(undefined)
    const clock=vi.spyOn(performance,'now').mockReturnValue(100)
    try{
        const index=100003
        half.id='king:slime:1'
        sender.actors[index]=half
        host.scene.events.emit('adventure-result',host.m,{kind:'extraction',result:'Soberana',floor:host.scene.floor},half)
        const result=sender.send.mock.calls.at(-1)![1]
        expect(result.outcome.victim).toBe(index)
        expect(receiver.actors[index]).toBeUndefined()
        receiver.combat.receive(result)
        receiver.combat.revealAudio(1,new Set([guest.enemy]))
        expect(show).not.toHaveBeenCalled()
        if(kind==='expired')clock.mockReturnValue(101+replicaAudioWindowMs)
        if(kind!=='ally')replica.id=half.id
        receiver.actors[index]=replica
        receiver.combat.revealAudio(2,new Set([replica]))
        const expected=kind==='enemy'?['extract','rise']:[]
        expect(show.mock.calls.map(c=>c[1])).toEqual(expected)
        receiver.combat.receive({...result,seq:result.seq+1})
        receiver.combat.revealAudio(3,new Set([replica]))
        expect(show.mock.calls.map(c=>c[1])).toEqual(expected)
        for(const [victim] of show.mock.calls)expect(victim).toBe(replica)
    }finally{
        show.mockRestore()
        clock.mockRestore()
        for(const side of [sender,receiver]){side.special.dispose();side.combat.dispose()}
    }
})

it('returns a shadow once when Deatheater interrupts the cast before the first snapshot',()=>{
    const host=court(),guest=court()
    const trait=new DeathEaterTrait(['serginho'])
    trait.activeStage=2
    trait.applyModifier(host.m)
    const shadow=host.raise().unit
    shadow.id='summon:1'
    shadow.teleportTo(90,130)
    shadow.health=8
    const sender=setup(host,true),receiver=setup(guest,false)
    const names=['absorb','transform','return']
    const clips=names.map(k=>vi.spyOn(shadowVisuals.get(k)!,'createAnimation').mockReturnValue(k))
    const skull=vi.spyOn(necromancyVisuals.skull,'createAnimation').mockReturnValue('skull')
    try{
        host.m.gainMana(host.m.maxMana)
        expect(shadow.active).toBe(false)
        host.m.teleportTo(230,270)
        vi.spyOn(host.m,'onDieFx').mockImplementation(()=>{})
        host.m.takeDamage(1e6,host.enemy,'normal')
        expect(host.m.army.waiting).toBe(true)
        expect(shadow.active).toBe(true)
        expect([shadow.x,shadow.y,shadow.health]).toEqual([90,130,8])
        shadow.teleportTo(97,132)
        guest.m.active=guest.m.visible=false
        const frame=sender.special.capture()
        expect(frame.minions[0]).toMatchObject({x:97,y:132,hp:8,shadow:{returnPoint:{x:90,y:130}}})
        receiver.combat.apply(sender.combat.capture())
        receiver.special.apply(frame)
        receiver.special.apply(sender.special.capture())
        const synced=new AdventureA10Events(guest.scene,[guest.m,guest.enemy])
        synced.apply(frame,true)
        synced.apply(sender.special.capture())
        synced.dispose()
        expect(receiver.created.filter(k=>k.startsWith('fx-serginho-'))).toEqual(names.map(k=>`fx-serginho-${k}`))
        expect(receiver.active.find(s=>s.texture.key==='fx-serginho-return')).toMatchObject({x:90,y:114})
    }finally{
        skull.mockRestore()
        for(const clip of clips)clip.mockRestore()
        for(const side of [sender,receiver]){side.special.dispose();side.combat.dispose()}
    }
})

it.each(['before','after','hidden','resync','delayed sight'])('waits for confirmed extraction visibility: %s',order=>{
    const host=court(),guest=court()
    const sender=setup(host,true),receiver=setup(guest,false)
    const show=vi.spyOn(fx,'shadowFx').mockReturnValue(undefined)
    const clock=vi.spyOn(performance,'now').mockReturnValue(100)
    try{
        host.scene.events.emit('adventure-result',host.m,{kind:'extraction',result:'Elite',floor:host.scene.floor},host.enemy)
        const result=sender.send.mock.calls.at(-1)![1]
        const reveal=(seq:number)=>receiver.combat.revealAudio(seq,new Set([guest.enemy]))
        guest.enemy.visible=order==='after'
        if(order==='after')reveal(1)
        receiver.combat.receive(result)
        if(order!=='after'){
            expect(show).not.toHaveBeenCalled()
            if(order==='resync')receiver.combat.resetAudio(1)
            if(order==='hidden'||order==='delayed sight'){
                reveal(1)
                expect(show).not.toHaveBeenCalled()
                if(order==='hidden')clock.mockReturnValue(101+replicaAudioWindowMs)
            }
            guest.enemy.visible=true
            reveal(2)
        }
        receiver.combat.receive(result)
        receiver.combat.receive({...result,seq:result.seq+1})
        reveal(3)
        expect(show.mock.calls.map(c=>c[1])).toEqual(['hidden','resync'].includes(order)?[]:['extract','rise'])
        expect(result.world).toBe(1)
    }finally{
        show.mockRestore()
        clock.mockRestore()
        for(const side of [sender,receiver]){side.special.dispose();side.combat.dispose()}
    }
})

it('presents extraction and return only through their events and restores the persistent crown silently',()=>{
    const host=court(), guest=court()
    const shadow=host.raise().unit
    shadow.id='summon:1'
    const sender=setup(host,true),receiver=setup(guest,false)
    const crown={
        visible:false,setVisible(value:boolean){this.visible=value},
        setPosition:vi.fn().mockReturnThis(),setDepth:vi.fn(),clear:vi.fn(),
        lineStyle:vi.fn(),beginPath:vi.fn(),moveTo:vi.fn(),lineTo:vi.fn(),strokePath:vi.fn(),destroy:vi.fn(),
    }
    Object.assign(guest.scene.add,{graphics:()=>crown})
    fx.monarchCrown(guest.m)
    const names=['extract','rise','absorb','transform','return']
    const clips=names.map(k=>vi.spyOn(shadowVisuals.get(k)!,'createAnimation').mockReturnValue(k))
    const present=(full=false)=>{
        receiver.combat.apply(sender.combat.capture(full))
        receiver.special.apply(sender.special.capture(),full)
        guest.scene.events.emit('postupdate')
    }
    const drawn=()=>receiver.created.filter(k=>k.startsWith('fx-serginho-'))
    try{
        fx.shadowFx(host.enemy,'extract')
        fx.shadowFx(shadow,'rise')
        const result={seq:1,world:1,index:0,action:'result',outcome:{kind:'extraction',victim:1,result:'Soberana',floor:guest.scene.floor}}
        receiver.combat.revealAudio(1,new Set([guest.enemy]))
        receiver.combat.receive(result)
        receiver.combat.receive(result)
        present()
        expect(drawn()).toEqual(['fx-serginho-extract','fx-serginho-rise'])
        expect(fx.peerCrownSize.get(guest.m)).toBe(1)
        expect(crown.visible).toBe(true)
        expect(crown.strokePath).toHaveBeenCalled()
        host.m.castAbility()
        present()
        expect(crown.visible).toBe(false)
        host.m.army.form.end()
        present()
        present()
        expect(drawn()).toEqual(names.map(k=>`fx-serginho-${k}`))
        receiver.special.dispose()
        guest.scene.events.emit('postupdate')
        expect(crown.visible).toBe(false)
        present(true)
        expect(drawn()).toEqual(names.map(k=>`fx-serginho-${k}`))
        expect(crown.visible).toBe(true)
        expect(guest.m.army.field.size).toBe(0)
        host.m.active=false
        present()
        expect(crown.visible).toBe(false)
    }finally{
        for(const clip of clips)clip.mockRestore()
        for(const side of [sender,receiver]){side.special.dispose();side.combat.dispose()}
    }
})

it.each([[false,2],[true,2],[false,0],[true,0]] as const)('draws once across both paths (death before capture: %s, physical shadows: %i)',(fatal,count)=>{
    const host=court(), guest=court()
    for(let i=1;i<=count;i++)host.raise().unit.id=`summon:${i}`
    const sender=setup(host,true),receiver=setup(guest,false)
    const effects=['absorb','transform','crown'].map(name=>shadowVisuals.get(name)!)
    const clips=effects.map(v=>vi.spyOn(v,'createAnimation').mockReturnValue(v.textureKey))
    try{
        host.m.gainMana(host.m.maxMana)
        expect(host.m.army.form.bonus).toBeDefined()
        fx.shadowFx(host.m,'crown')
        const [absorb,transform,crown]=effects.map(v=>v.textureKey)
        const expected=[...Array(count).fill(absorb),transform,crown]
        expect(sender.created).toEqual(expected)
        if(fatal){
            vi.spyOn(host.m,'onDieFx').mockImplementation(()=>{})
            host.m.takeDamage(1e6,host.enemy,'normal')
            expect(host.m.active).toBe(false)
            expect(host.u.active).toBe(true)
            expect(host.m.army.field.size).toBe(0)
            expect(host.m.army.form.bonus).toBeUndefined()
            guest.m.active=guest.m.visible=false
        }
        const frame={shots:sender.combat.capture(),special:sender.special.capture()}
        for(let i=0;i<2;i++){
            receiver.combat.apply(frame.shots)
            receiver.special.apply(frame.special)
        }
        expect(receiver.created.sort()).toEqual(expected.sort())
        const synced=new AdventureA10Events(guest.scene,[guest.m])
        synced.apply(frame.special,true)
        synced.apply(sender.special.capture())
        expect(receiver.created).toHaveLength(expected.length)
        synced.dispose()
        expect(sender.combat.capture(true).map(s=>s[1])).toEqual([crown])
        if(fatal){
            expect(receiver.special.minions.size).toBe(0)
            const reconnect=new AdventureA10Events(guest.scene,[guest.m])
            reconnect.apply(frame.special,true)
            reconnect.apply(sender.special.capture())
            expect(receiver.created).toHaveLength(expected.length)
            reconnect.dispose()
            for(const sprite of sender.active)sprite.emit('animationcomplete')
            expect(sender.special.capture().absorbed).toEqual([])
            expect(sender.special.capture().transformations).toEqual([])
        }
    }finally{
        for(const clip of clips)clip.mockRestore()
        for(const side of [sender,receiver]){side.special.dispose();side.combat.dispose()}
    }
})

it('shows each cast once when the live and return frames are lost',()=>{
    const {m,scene,raise}=court()
    const host=new AdventureA10Events(scene,[m])
    const guest=court()
    const peer=new AdventureA10Events(guest.scene,[guest.m])
    peer.apply(host.capture(),true)
    const a=raise().unit
    a.id='summon:1'
    m.castAbility()
    const show=vi.spyOn(fx,'shadowFxAt').mockReturnValue(undefined)
    try{
        const frame=host.capture()
        peer.apply(frame)
        expect(show.mock.calls.map(c=>c[2])).toEqual(['absorb','transform'])
        expect(show.mock.calls[0][1]).toMatchObject({x:a.x,y:a.y,depth:a.depth})
        expect(show.mock.calls[0][3]).toBe(guest.m)
        peer.apply({...frame,absorbed:[]})
        peer.apply(host.capture())
        expect(show).toHaveBeenCalledTimes(2)
        m.emit('animationcomplete')
        m.army.form.end()
        expect(m.castAbility()).toBe(true)
        peer.apply(host.capture())
        expect(show.mock.calls.map(c=>c[2])).toEqual(['absorb','transform','absorb','transform'])
        const reconnect=new AdventureA10Events(guest.scene,[guest.m])
        reconnect.apply(host.capture(),true)
        reconnect.apply(host.capture())
        expect(show).toHaveBeenCalledTimes(4)
        reconnect.dispose()
    }finally{show.mockRestore();peer.dispose()}
})

it('presents suction and return once per shadow and silently restores a full frame',()=>{
    const {m,scene,raise}=court()
    const a=raise().unit
    a.id='summon:1'
    raise().unit.id='summon:2'
    const host=new AdventureA10Events(scene,[m])
    const guest=court()
    const make=()=>({
        active:true,visible:true,setPosition:vi.fn().mockReturnThis(),setScale:vi.fn().mockReturnThis(),
        setFrame:vi.fn().mockReturnThis(),setDepth:vi.fn().mockReturnThis(),setAlpha:vi.fn().mockReturnThis(),
        setOrigin:vi.fn().mockReturnThis(),setTint:vi.fn(),destroy:vi.fn(),
    })
    Object.assign(guest.scene,{textures:{exists:(k:string)=>!k.startsWith('fx-'),get:()=>({has:()=>true})},add:{sprite:make,rectangle:make}})
    const peer=new AdventureA10Events(guest.scene,[guest.m])
    const live=host.capture()
    m.castAbility()
    const suspended=host.capture()
    m.army.form.end()
    const returned=host.capture()
    const show=vi.spyOn(fx,'shadowFxAt').mockReturnValue(undefined)
    try{
        peer.apply(live,true)
        expect(peer.minions.has(a.id)).toBe(true)
        peer.apply(suspended)
        peer.apply(suspended)
        expect(peer.minions.has(a.id)).toBe(false)
        expect(show.mock.calls[0]?.[3]).toBe(guest.m)
        peer.apply(returned)
        peer.apply(returned)
        expect(show.mock.calls.map(c=>c[2])).toEqual(['absorb','absorb','transform','return','return'])
        show.mockClear()
        peer.apply(suspended,true)
        peer.apply(suspended)
        peer.apply(returned,true)
        expect(show).not.toHaveBeenCalled()
        peer.apply(suspended,true)
        peer.apply(returned)
        expect(show.mock.calls.map(c=>c[2])).toEqual(['return','return'])
    }finally{show.mockRestore();peer.dispose()}
})
import {characterDetails} from '../../src/game/systems/Adventure/AdventureCharacterPresentation'

it('sends serializable guard state and forbids replica rerolls',()=>{
    const {m,raise,foe,scene,roll,addPlayer}=court()
    const a=raise()
    m.castAbility()
    const view=structuredClone(characterDetails(m))
    expect(view.guard?.units[0]).toMatchObject({id:a.data.id,state:'Absorvida'})
    Object.defineProperty(scene,'isAdventureReplica',{value:true})
    const local=addPlayer(new Serginho(scene,'replica'))
    local.gainMana(local.maxMana)
    expect(local.mana).toBe(local.maxMana)
    expect(local.army.form.bonus).toBeUndefined()
    const v=foe()
    v.health=0
    m.army.extract(v)
    expect(roll).toHaveBeenCalledOnce()
})
