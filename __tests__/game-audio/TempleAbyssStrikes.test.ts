import {it,expect,vi} from "vitest"
import {BossStrikeAudio} from "../../src/game/systems/Audio/BossStrikeAudio"
import {bossCatalog} from "../../src/game/systems/Adventure/Expedition/AdventureBossCatalog"
import {bossPlan} from "../../src/game/systems/Adventure/Expedition/AdventureBossPlan"
import {templeStrike,templeExamples} from "../../src/game/systems/Audio/TempleAbyssAudioCatalog"
import type {Creature} from "../../src/game/creature/Creature"

const strikes=bossCatalog.filter(e=>templeStrike(e.id))
it("confere o roteiro procedural e localiza os demais golpes",()=>{
    expect(strikes).toHaveLength(8)
    expect(Object.keys(templeExamples)).toHaveLength(12)
    for(const [theme,seed,monster] of [["celestial-temple",1483,"seraph"],["abyssal-void",1327,"devourer"]] as const){
        const plan=(seed:number)=>bossPlan({size:"small",theme,seed,floor:1})
        expect(plan(seed).monster).toBe(monster)
        const remaining=new Set(strikes.filter(e=>e.theme===theme).map(e=>e.id))
        for(const i of [seed,monster==="seraph"?1:3])
            for(const a of plan(i).attacks) remaining.delete(a)
        expect(remaining.size).toBe(0)
    }
})
it.each(strikes)("$id: portadores distintos, ameaça, aceleração, confirmação única e cancelamento",({id,attack})=>{
    const hero={active:true,health:1,visible:true,x:2,y:0}
    const stop=vi.fn(),clock={nowMs:0,speed:1}
    const audio={hero,canHear:()=>true,sees:()=>true,audible:()=>true,dungeonMetric:vi.fn(),
        play:vi.fn((_key,_p,_a,_v,o)=>{o.started?.();return {stop}})}
    const actor={...hero,name:"slime",scene:{audioDirector:audio,combatClock:clock,appearance:{theme:"celestial-temple"}}} as unknown as Creature
    const lane={kind:0,origin:{x:0,y:0},angle:0,points:[hero],duration:attack.duration,remaining:attack.duration,length:40,radius:5}
    const s={...lane,lanes:[lane,lane,lane]}
    const a=new BossStrikeAudio(),b=new BossStrikeAudio()
    const other={...actor} as Creature
    a.update(actor,id,s,1);a.update(actor,id,s,1)
    b.update(other,id,s,1)
    clock.speed=5
    a.update(actor,id,s,1)
    expect(audio.play.mock.calls[0][4]).toMatchObject({victim:hero,priority:1})
    expect(audio.play.mock.calls.at(-1)![4].timing().duration).toBeCloseTo(s.duration/5000)
    b.cancel();b.resolve(other,id,s,1)
    a.resolve(actor,id,s,1);a.resolve(actor,id,s,1)
    expect(audio.play.mock.calls.map(c=>c[0]).filter(k=>!k.endsWith("-build"))).toEqual(
        [`${id}-warning`,`${id}-warning`,`${id}-burst`,`${id}-tail`])
    a.restore()
    expect(audio.play.mock.calls.at(-1)![4].valid()).toBe(false)
})
