import {afterAll,it,expect,vi} from "vitest"
import {arena} from "../support/robiltonArena"
import {IceLightningAudio} from "../../src/game/systems/Audio/IceLightningAudio"
import {launch} from "../../src/game/systems/Adventure/Expedition/AdventurePendingCombat"
import {CharacterRegistry} from "../../src/game/creature/CharacterRegistry"
import {RodolfoNukeFx} from "../../src/game/fx/RodolfoNukeFx"
import {Dot} from "../../src/game/objects/StatusEffect/Dot"
import {fixture} from "../support/audioFixture"
import {sounds} from "../../src/game/systems/Audio/AudioCatalog"

afterAll(()=>{vi.unstubAllGlobals()})

it("o escudo silencia o pulso periódico e confirma a defesa nuclear",()=>{
    const a=battle(),r=a.addPlayer(CharacterRegistry.create("rodolfo",a.s,"r"))
    a.target.shield=100000
    const dot=new Dot({target:a.target,user:r,duration:500,tickRate:100,tickDamage:10,damageType:"fire",abilityName:"Burn"})
    dot.tick()
    expect(a.target.shield).toBeLessThan(100000)
    expect(a.cues()).toEqual([])
    new RodolfoNukeFx(r,a.target.x,a.target.y,10,80,"Nuclear",{elapsed:50,damaged:false})
    Reflect.apply(a.counters.at(-1)!.onUpdate!,null,[{getValue:()=>1}])
    expect(a.cues()).toEqual(["fateBlast","absorb"])
})

function battle(){
    const a=arena()
    const audio={ice:new IceLightningAudio(a.s),canHear:()=>true,emit:vi.fn(),startPersistent:vi.fn(),stopPersistent:vi.fn(),movePersistent:vi.fn()}
    Object.assign(a.s,{audioDirector:audio})
    return {...a,...audio,cues:()=>audio.emit.mock.calls.map(([key])=>key)}
}
it("a interrupção da carga impede a soltura mesmo se o tween concluir",()=>{
    const a=battle()
    a.r.castAbility()
    const finish=a.counters.at(-1)!.onComplete!
    a.r.frozen=true
    Reflect.apply(finish,null,[])
    expect(a.cues()).toEqual(["massStart"])
    expect(a.stopPersistent).toHaveBeenCalledOnce()
})
it("a flecha confirma a marca uma vez; a parede colapsa a estrela e rompe o orbe",()=>{
    const a=battle()
    a.r.landAttack()
    const arrow=a.overlaps.at(-1)!
    arrow.callback(arrow.projectile,a.target)
    expect(a.cues()).toEqual(["massArrow","massHit","massMark"])
    const collider=vi.spyOn(a.s.physics.add,"collider")
    a.r.castAbility()
    Reflect.apply(a.counters.at(-1)!.onComplete!,null,[])
    const shot=a.overlaps.at(-1)!
    Object.assign(shot.projectile,{x:a.target.x,y:a.target.y})
    const wall=collider.mock.calls.at(-1)![2]!
    Reflect.apply(wall,null,[])
    Reflect.apply(wall,null,[])
    expect(a.cues().slice(3)).toEqual(["massStart","massFlight","massCollapse","massBreak"])
})
it("Robilton só pode anunciar o colapso da estrela após a detonação",async()=>{
    const a=battle()
    const {director,events,sources}=fixture()
    const now=vi.spyOn(performance,"now").mockReturnValue(1000)
    const metric=vi.fn()
    try{
        await Promise.all(sounds.massCollapse.files.map(file=>director.mixer!.cache.get(file)))
        a.r.castAbility()
        Reflect.apply(a.counters.at(-1)!.onComplete!,null,[])
        const shot=a.overlaps.at(-1)!
        Object.assign(a.s,{audioDirector:director})
        events.on("audio-metric",metric)
        a.r["announceCollapse"](shot.projectile,a.target.x,a.target.y)
        expect(sources).toHaveLength(0)
        expect(metric).toHaveBeenCalledWith("skill_early_blocked",1)
        expect(metric).not.toHaveBeenCalledWith("played",1)
        now.mockReturnValue(1100)
        shot.callback(shot.projectile,a.target)
        const voices=[...director.mixer!.voices].filter(v=>v.key==="massCollapse")
        expect(voices).toHaveLength(1)
        expect(voices[0].resolution?.at).toBe(1100)
        expect(metric).toHaveBeenCalledWith("played",1)
        expect(metric).not.toHaveBeenCalledWith("skill_early",1)
        expect(metric.mock.calls.filter(([key])=>key==="skill_early_blocked")).toHaveLength(1)
    }finally{director.dispose();now.mockRestore()}
})
it.each(["flight","charge","hole","fresh"])("gravidade %s só resolve fases pendentes",phase=>{
    const a=battle(),state=a.r.gravity(new Map())
    const saved={x:a.target.x,y:a.target.y,remaining:70,radius:32}
    if(phase==="fresh") a.r.castAbility()
    else {
        if(phase==="hole") state.holes.push({...saved,strength:1})
        if(phase==="charge") state.channel={...saved,duration:100,multiplier:1}
        if(phase==="flight") state.flying.push({...saved,angle:0,target:undefined,multiplier:1})
        a.r.resumeGravity(state,new Map())
        expect(a.cues()).toEqual([])
    }
    if(phase!=="hole"){
        if(phase!=="flight") Reflect.apply(a.counters.at(-1)!.onComplete!,null,[])
        const expire=a.timers.at(-1)!
        const shot=a.overlaps.at(-1)!
        if(phase==="fresh") shot.callback(shot.projectile,a.target)
        expire.callback()
        expect(a.cues().filter(k=>k==="massCollapse")).toHaveLength(1)
        expect(a.cues().includes("massFlight")).toBe(phase!=="flight")
    }
    expect(a.startPersistent.mock.calls.at(-1)?.[1]).toBe("massHole")
})
it("não repete água nem broca e preserva vítimas",()=>{
    const a=battle(),r=a.addPlayer(CharacterRegistry.create("rodolfo",a.s,"r"))
    const base={owner:"r",x:45,y:20,angle:0,remaining:100}
    r.target=a.target
    launch([{...base,kind:"water"},{...base,kind:"drill",damage:20,hit:["t"]}],new Map([["r",r],["t",a.target]]))
    expect(a.cues()).toEqual([])
    a.resolveProjectiles()
    expect(a.cues()).toEqual(["fateDrop"])
})
it.each([false,true])("Nuclear: retoma sem repetir ignição, damaged=%s",damaged=>{
    const a=battle(),r=a.addPlayer(CharacterRegistry.create("rodolfo",a.s,"r"))
    new RodolfoNukeFx(r,a.target.x,a.target.y,1,80,"Nuclear",{elapsed:damaged?550:50,damaged})
    expect(a.cues()).toEqual([])
    const tween=a.counters.at(-1)!
    for(let i=0;i<2;i++) Reflect.apply(tween.onUpdate!,null,[{getValue:()=>1}])
    expect(a.cues()).toEqual(damaged?[]:["fateBlast"])
})
