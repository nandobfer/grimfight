import {it,expect,vi} from "vitest"
import {BossStrikeAudio} from "../../src/game/systems/Audio/BossStrikeAudio"
import {bossCatalog} from "../../src/game/systems/Adventure/Expedition/AdventureBossCatalog"
import {bossPlan} from "../../src/game/systems/Adventure/Expedition/AdventureBossPlan"
import {rage} from "../../src/game/systems/Audio/InfernoNecropolisAudio"
import type {Creature} from "../../src/game/creature/Creature"

it.each(bossCatalog.filter(e=>["infernal-throne","necropolis"].includes(e.theme)))("$id: rotação mista, aceleração, retomada e interrupção",({id,attack})=>{
    const hero={x:2,y:0,active:true,visible:true,health:1}
    const stop=vi.fn()
    const audio={hero,audible:()=>true,sees:()=>true,canHear:()=>true,dungeonMetric:vi.fn(),
        play:vi.fn((_key,_point,_actor,_volley,options)=>{options.started?.();return {stop}})}
    const clock={speed:1,nowMs:0}
    const actor={...hero,name:"lich",scene:{audioDirector:audio,combatClock:clock}} as unknown as Creature
    const s={...attack,kind:0,origin:{x:0,y:0},angle:0,length:100,points:[hero,hero],remaining:attack.duration}
    const sound=new BossStrikeAudio()
    sound.update(actor,id,s,1)
    expect(audio.play.mock.calls[0][4]).toMatchObject({priority:1,victim:hero})
    clock.speed=3
    sound.update(actor,id,s,1)
    expect(audio.play.mock.calls.at(-1)![4].timing().duration).toBeCloseTo(s.remaining/3000)
    sound.resolve(actor,id,s,1);sound.resolve(actor,id,s,1)
    expect(audio.play.mock.calls.map(c=>c[0]).filter(k=>!k.endsWith("-build"))).toEqual([`${id}-warning`,`${id}-burst`,`${id}-tail`])
    sound.update(actor,id,s,2,true)
    const last=audio.play.mock.calls.at(-1)!
    expect(last[0]).toBe(`${id}-build`)
    sound.cancel()
    expect(last[4].valid()).toBe(false)
    expect(stop).toHaveBeenCalled()
    expect(audio.dungeonMetric).toHaveBeenCalledTimes(1)
})
it("confere referências de escuta e fúria da espécie",()=>{
    const config={size:"small",floor:1} as const
    const fire=bossPlan({...config,theme:"infernal-throne",seed:415})
    expect(fire.monster).toBe("archdemon")
    expect(fire.attacks).toContain("hell-charge")
    expect(bossPlan({...config,theme:"necropolis",seed:20}).monster).toBe("lich")
    expect(bossPlan({...config,theme:"infernal-throne",seed:76}).monster).toBe("archdemon")
    expect(bossPlan({...config,theme:"necropolis",seed:47279}).monster).toBe("lich")
    expect(rage("lich")).toBe("lichRage")
    expect(rage("archdemon")).toBe("demonRage")
})
