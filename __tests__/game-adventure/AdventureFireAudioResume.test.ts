import {EventEmitter} from "node:events"
import {it,expect,vi} from "vitest"
import {beginFire,FireAbilityAudio} from "../../src/game/systems/Audio/FireAbilityAudio"
import {Lifetime} from "../../src/game/tools/Lifetime"
import type {AudioDirector} from "../../src/game/systems/Audio/AudioDirector"
import type {Creature} from "../../src/game/creature/Creature"

it("hidratação anterior ao diretor retoma só o fluxo vigente, sem ignição, corte nem descarga",()=>{
    const events=new EventEmitter(),play=vi.fn()
    const scene={events,state:"fighting",combatClock:{nowMs:100}}
    const actor={scene,active:true,visible:true} as unknown as Creature
    const victim={...actor} as Creature
    const stop=beginFire(actor,"fireRayFlow",victim,80,true)
    beginFire(actor,"flameSlashDraw",victim,60,true)
    beginFire(actor,"fireRayFlow",victim,40,true)()
    const director={life:new Lifetime(),play,audible:()=>true,sees:()=>true,moveFire:()=>false,stopPersistent:vi.fn()}
    const fire=new FireAbilityAudio(actor.scene,director as unknown as AudioDirector)
    Object.assign(scene,{audioDirector:{fire}})
    events.emit("postupdate")
    expect(play).toHaveBeenCalledOnce()
    expect(play.mock.calls[0][0]).toBe("fireRayFlow")
    expect(play.mock.calls[0][4].resumed).toBe(true)
    expect([...fire.phases.values()][0].until).toBe(180)
    stop()
    expect(director.stopPersistent).toHaveBeenCalledOnce()
    director.life.dispose()
})
