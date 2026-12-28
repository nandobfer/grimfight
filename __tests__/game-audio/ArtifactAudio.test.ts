import {it,expect,vi} from "vitest"
import {iceArena} from "./iceArena"
import {ItemRegistry} from "../../src/game/systems/Items/ItemRegistry"
import {TitanicHydraCone} from "../../src/game/systems/Items/TitanicHydraCone"
import {Game} from "../../src/game/scenes/Game"
import {BonusHealthAugment} from "../../src/game/systems/Augment/BonusHealthAugment"
import {MonsterRegistry} from "../../src/game/creature/monsters/MonsterRegistry"
import {ColossusAugment} from "../../src/game/systems/Augment/ColossusAugment"
import {Grid} from "../../src/game/tools/Grid"
import {ArenaGeometry} from "../../src/game/systems/Arena/ArenaGeometry"
import {classic} from "../../src/game/systems/Arena/ArenaPresets"
import {PlayerTeam} from "../../src/game/creature/character/PlayerTeam"
import {CharacterRegistry} from "../../src/game/creature/CharacterRegistry"
import {gearHit} from "../../src/game/systems/Audio/ArtifactAudio"

it("Colossus acompanha a entrada na frente depois da escolha e ignora reconstruções",async()=>{
    const {scene,play}=iceArena(),choice=new ColossusAugment()
    const grid=Object.assign(Object.create(Grid.prototype),{scene,showDropOverlay:vi.fn(),
        hideDropOverlay:vi.fn(),showHighlightAtWorld:vi.fn(),hideHighlight:vi.fn(),updateCharacterCount:vi.fn()})
    Object.assign(scene,{state:"idle",canPrepare:()=>true,runArena:new ArenaGeometry(classic),arenaDebug:undefined,
        grid,preparation:undefined,camera:{getWorldPoint:(x,y)=>({x,y})}})
    const team=scene.playerTeam=new PlayerTeam(scene,true)
    vi.spyOn(scene,"saveProgress").mockImplementation(()=>{})
    vi.spyOn(team,"saveCurrentCharacters").mockImplementation(()=>{})
    const actor=CharacterRegistry.create("reno",scene,"reno")
    team.addCombatant(actor)
    const back=grid.cellToCenter(1,classic.rows-1), front=grid.cellToCenter(1,classic.enemyRows)
    team.placeAt(actor,back,{refreshStats:true})
    expect(actor.getPlacement()).toBe("back")
    scene.runProgression.offerAugments([choice])
    expect(scene.chooseAugment(choice)).toBe(true)
    expect(play).not.toHaveBeenCalledWith("colossus")
    const scale=actor.scale
    const pointer={downX:back.x,downY:back.y,worldX:front.x,worldY:front.y,wasTouch:true,event:{type:"touchend"}}
    vi.stubGlobal("window",new EventTarget())
    vi.stubGlobal("document",new EventTarget())
    try {
        actor.input={}
        actor.emit("dragstart",pointer)
        actor.emit("drag",pointer,front.x,front.y)
        actor.emit("dragend",pointer)
        expect(play.mock.calls.map(([key])=>key)).toEqual(["liftHero","landHero","colossus"])
    } finally {vi.unstubAllGlobals()}
    expect({x:actor.boardX,y:actor.boardY}).toEqual(front)
    expect(actor.getPlacement()).toBe("front")
    expect(actor.scale).toBeGreaterThan(scale)
    await Promise.resolve()
    actor.refreshStats()
    scene.isHydratingSavedRun=true
    team.placeAt(actor,back,{refreshStats:true})
    team.placeAt(actor,front,{refreshStats:true})
    scene.isHydratingSavedRun=false
    actor.refreshStats()
    expect(play.mock.calls.filter(([key])=>key==="colossus")).toHaveLength(1)
})

it.each([false,true])("ruptura preserva defesa e assinatura pelo dano real (letal=%s)",lethal=>{
    const a=iceArena(),actor=a.hero("reno"),victim=a.enemy
    victim.health=lethal?5:50
    victim.shield=2
    gearHit(actor,"goldcollector",victim,()=>victim.takeDamage(10,actor,"true",false,false,"Gold Collector"))
    expect(victim.health<=0).toBe(lethal)
    expect(a.cues().slice(0,2)).toEqual(["breach","goldcollector"])
    expect(a.emit.mock.calls[1][5]).toBe(a.emit.mock.calls[0][5])
})

it("o crescimento confirmado soa uma vez; reconstruções e pilhas anteriores ficam mudas",()=>{
    const a=iceArena(), actor=a.hero("reno")
    const item=ItemRegistry.create("titanresolve",a.scene,true)
    item.applyModifier(actor)
    const scale=actor.scale
    for(let i=0;i<1000 && actor.scale===scale;i++){
        expect(a.cues()).toEqual([])
        actor.emit("damage-taken",1,a.enemy)
    }
    expect(actor.scale).toBeGreaterThan(scale)
    actor.emit("damage-taken",1,a.enemy)
    actor.emit("scale-rebuilt")
    actor.emit("stats-rebuilt")
    expect(a.cues()).toEqual(["titanresolve"])
})

it.each(["redbuff","morello","sunfire"])("renovar %s não reacende o som",key=>{
    const a=iceArena(),actor=a.hero("reno")
    ItemRegistry.create(key,a.scene,true).applyModifier(actor)
    for(let i=0;i<2;i++){
        if(key==="sunfire")actor.emit("damage-taken",1,a.enemy)
        else actor.emit("dealt-damage",a.enemy)
    }
    for(const effect of a.enemy.statusEffects)effect.tick?.()
    expect(a.cues()).toEqual([key])
})

it("ataque básico mantém o mesmo contato com duas cópias da Hydra",()=>{
    const a=iceArena(),actor=a.hero("reno")
    vi.spyOn(actor,"calculateDamage").mockImplementation(value=>({value,crit:false}))
    actor.onAttackLand("normal",a.enemy)
    const basic=a.cues()
    expect(basic.length).toBeGreaterThan(0)
    a.emit.mockClear()
    for(let i=0;i<2;i++)ItemRegistry.create("titanichydra",a.scene,true).applyModifier(actor)
    actor.onAttackLand("normal",a.enemy)
    expect(a.cues().filter(k=>k!=="titanichydra")).toEqual(basic)
    const ids=a.emit.mock.calls.filter(([key])=>key==="titanichydra").map(call=>call[5])
    expect(new Set(ids).size).toBe(2)
})

it.each(["frozen","died"])("Prowler cancela a aproximação em %s",cause=>{
    const a=iceArena(),actor=a.hero("reno")
    const cancelCue=vi.fn()
    Object.assign(a.scene.audioDirector,{cancelCue})
    let land
    vi.spyOn(actor,"pounceToTarget").mockImplementation((_,cb)=>{land=cb;return vi.fn()})
    ItemRegistry.create("prowlersclaw",a.scene,true).applyModifier(actor)
    actor.emit("kill",{})
    actor.emit(cause)
    land()
    expect(a.cues()).toEqual(["prowlersclaw"])
    expect(cancelCue).toHaveBeenCalledWith(a.emit.mock.calls[0][5])
})

it("Dawncore só soa ao atingir o piso por conjuração",()=>{
    const a=iceArena(), actor=a.hero("reno")
    actor.maxMana=100
    ItemRegistry.create("dawncore",a.scene,true).applyModifier(actor)
    expect(a.cues()).toEqual([])
    let before
    do {
        before=actor.maxMana
        actor.emit("cast")
        if(a.cues().length)break
    } while(actor.maxMana<before)
    expect(actor.maxMana).toBeLessThan(before)
    const floor=actor.maxMana
    actor.emit("cast")
    expect(actor.maxMana).toBe(floor)
    expect(a.cues()).toEqual(["dawncore"])
})

it("conjuração sem alvo e cura sem ganho ficam silenciosas",()=>{
    const a=iceArena(),actor=a.hero("reno")
    actor.target=undefined
    actor.health=actor.maxHealth
    for(const k of ["ludenstempest","innervatinglocket"])ItemRegistry.create(k,a.scene,true).applyModifier(actor)
    actor.emit("cast")
    expect(a.cues()).toEqual([])
    actor.health/=2
    actor.emit("cast")
    expect(a.cues()).toEqual(["innervatinglocket"])
})

it.each(["afterAttack","attack-impact","cast"])("uma assinatura por área: %s",event=>{
    const a=iceArena(), actor=a.hero("reno"), victim=a.enemy
    const other=a.addEnemy(MonsterRegistry.create("zombie",a.scene),victim.x+1,victim.y)
    const key=event==="cast"?"ludenstempest":"titanichydra"
    const point=event==="cast"?victim:new TitanicHydraCone(actor,victim)
    const item=ItemRegistry.create(key,a.scene,true)
    item.applyModifier(actor)
    const before=other.health
    if(event==="attack-impact")actor.frozen=true
    actor.emit(event,victim)
    expect(other.health).toBeLessThan(before)
    expect(a.cues().filter(k=>k===key)).toEqual([key])
    expect(a.emit).toHaveBeenCalledWith(key,expect.objectContaining({x:point.x,y:point.y}),actor,false,expect.anything(),expect.any(Number))
    expect(a.cues().some(k=>k.startsWith("hit-"))).toBe(false)
})

it("contato especial não duplica S02 e respeita absorção",()=>{
    const a=iceArena(), actor=a.hero("reno")
    ItemRegistry.create("nashor",a.scene,true).applyModifier(actor)
    actor.emit("afterAttack",a.enemy)
    expect(a.cues()).toEqual(["nashor"])
    a.enemy.shield=1e6
    actor.emit("afterAttack",a.enemy)
    expect(a.cues()).toEqual(["nashor","absorb"])
})

it("uma escolha aceita concede vidas e soa uma vez",()=>{
    const choice=new BonusHealthAugment(),play=vi.fn()
    const scene={playerLives:1,changePlayerLives:(n:number)=>scene.playerLives=n,
        audioDirector:{play},canPrepare:()=>true,runPersistence:{batch:fn=>fn()},
        runProgression:{takeAugmentOffer:vi.fn().mockReturnValueOnce(true)},
        playerTeam:{addAugment:aug=>aug.onPick({scene})}}
    expect(Game.prototype.chooseAugment.call(scene,choice)).toBe(true)
    expect(Game.prototype.chooseAugment.call(scene,choice)).toBe(false)
    expect(scene.playerLives).toBeGreaterThan(1)
    expect(play.mock.calls).toEqual([["bonushealth"]])
})
