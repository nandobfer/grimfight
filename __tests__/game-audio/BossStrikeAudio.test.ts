import {it,expect,vi} from "vitest"
import {BossStrikeAudio} from "../../src/game/systems/Audio/BossStrikeAudio"
import {bossCatalog} from "../../src/game/systems/Adventure/Expedition/AdventureBossCatalog"
import type {Creature} from "../../src/game/creature/Creature"

it.each(bossCatalog.filter(e=>["dark-dungeon","frozen-cathedral","forgotten-forest"].includes(e.theme)))("$id: prepara, acelera, resolve uma vez e cancela",({id,attack})=>{
    const hero={active:true,health:10,visible:true,x:5,y:0}
    const stop=vi.fn()
    const audio={hero,audible:()=>true,canHear:()=>true,sees:()=>true,dungeonMetric:vi.fn(),
        play:vi.fn((_key,_point,_actor,_volley,options)=>{options.started?.();return {stop}})}
    const clock={speed:1,nowMs:0}
    const actor={...hero,scene:{audioDirector:audio,combatClock:clock}} as unknown as Creature
    const sound=new BossStrikeAudio()
    const s={...attack,length:100,kind:0,angle:0,origin:{x:0,y:0},points:[hero],remaining:attack.duration}
    sound.update(actor,id,s,1)
    clock.speed=2
    sound.update(actor,id,s,1)
    expect(audio.play.mock.calls[0][4]).toMatchObject({priority:1,victim:hero})
    expect(audio.play.mock.calls.at(-1)![4].timing().duration).toBeCloseTo(s.remaining/2000)
    sound.resolve(actor,id,s,1)
    sound.resolve(actor,id,s,1)
    expect(audio.play.mock.calls.map(c=>c[0]).filter(k=>!k.endsWith("-build"))).toEqual([`${id}-warning`,`${id}-burst`,`${id}-tail`])
    sound.update(actor,id,s,2,true)
    const pending=audio.play.mock.calls.at(-1)![4]
    const n=audio.play.mock.calls.length
    sound.cancel()
    expect(pending.valid()).toBe(false)
    sound.resolve(actor,id,s,2)
    expect(audio.play).toHaveBeenCalledTimes(n)
    expect(stop).toHaveBeenCalled()
})
