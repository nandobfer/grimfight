import { expect,it,vi } from "vitest"
import { iceArena } from "./iceArena"
import { AdventureCombatEvents } from "../../src/game/systems/Adventure/Multiplayer/AdventureCombatEvents"
import type { AdventureSession } from "../../src/game/systems/Adventure/Multiplayer/AdventureSession"
import { sustain } from "../../src/game/systems/Audio/IceLightningAudio"

it("reconcilia pelo quadro observado sem reproduzir aberturas",()=>{
    const a=iceArena(),u=a.hero("ymir")
    const release=sustain(u,"novaWave",u,()=>.4)
    const frame=a.ice.capture([u])
    release()
    a.startPersistent.mockClear()
    a.stopPersistent.mockClear()
    Object.defineProperty(a.scene,"isAdventureReplica",{value:true})
    const observed=new Set([u])
    a.ice.apply(frame,[u],new Set())
    a.ice.apply([{...frame[0],progress:NaN}],[u],observed)
    expect(a.startPersistent).not.toHaveBeenCalled()
    a.ice.apply(frame,[u],observed)
    a.ice.apply(frame,[u],observed)
    expect(a.startPersistent).toHaveBeenCalledOnce()
    a.canHear.mockReturnValue(false)
    a.ice.sync()
    expect(a.stopPersistent).toHaveBeenCalledOnce()
    a.ice.apply([], [u],observed)
    expect(a.emit).not.toHaveBeenCalled()
})
it("valida origem, vítima, ordem e índice do salto na réplica",()=>{
    const a=iceArena(),u=a.hero("statikk")
    const actors=[u,a.enemy]
    const replica=new AdventureCombatEvents(a.scene,{host:false} as AdventureSession,actors,new Map(),vi.fn())
    replica.revealAudio(1,new Set(actors))
    const event={action:"action",event:"sparkJump",index:0,victim:1,seq:1,world:2,point:{x:50,y:20},step:1,occurrence:8}
    replica.receive(event)
    replica.receive(event)
    replica.receive({...event,seq:2,victim:undefined})
    replica.receive({...event,seq:3,index:1})
    replica.receive({...event,seq:4,step:0})
    replica.resetAudio(3)
    replica.revealAudio(4,new Set(actors))
    replica.receive({...event,seq:5})
    expect(a.play).toHaveBeenCalledOnce()
    expect(a.play.mock.calls[0][4]).toMatchObject({victim:a.enemy,step:1,occurrence:8})
})
