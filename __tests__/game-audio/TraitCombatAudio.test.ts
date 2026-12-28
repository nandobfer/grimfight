import {EventEmitter} from "node:events"
import {afterEach,it,expect,vi} from "vitest"
import {createCombatArena} from "../support/combatArena"
import {fixture,settle} from "../support/audioFixture"
import {audioSettings} from "../../src/game/systems/Audio/AudioSettings"
import {AdventureHealthPotion} from "../../src/game/systems/Adventure/Economy/AdventureHealthPotion"
import {AdventureEquipment} from "../../src/game/systems/Adventure/Economy/AdventureEquipment"
import {FERAL_THREATENED_HEALTH_RATIO,isFeralThreatened} from "../../src/game/systems/Traits/formulas/FeralTraitFormulas"
import {CharacterRegistry} from "../../src/game/creature/CharacterRegistry"
import {MonsterRegistry} from "../../src/game/creature/monsters/MonsterRegistry"
import {TraitsRegistry} from "../../src/game/systems/Traits/TraitsRegistry"
import {TraitAudio} from "../../src/game/systems/Audio/TraitAudio"
import {EventBus} from "../../src/game/tools/EventBus"
import {Dot} from "../../src/game/objects/StatusEffect/Dot"
import {Necromancer} from "../../src/game/creature/classes/Necromancer"
import {Summon} from "../../src/game/systems/Summon"
import {PlayerTeam} from "../../src/game/creature/character/PlayerTeam"
import {ItemRegistry} from "../../src/game/systems/Items/ItemRegistry"
import type {AudioDirector} from "../../src/game/systems/Audio/AudioDirector"
const runtime=await vi.hoisted(async()=>{
    const {createPhaserRuntimeStub}=await import("../support/phaserRuntimeStub")
    const stub=createPhaserRuntimeStub()
    const utils={String:stub.Utils.String,Array:{Shuffle:<T>(a:T[])=>a}}
    return Object.assign(globalThis,{Phaser:new Proxy(stub,{get:(o,k)=>k==="Utils"?utils:Reflect.get(o,k)})}).Phaser
})
vi.mock("phaser",()=>new Proxy({default:runtime},{get:(o,k)=>k in o?Reflect.get(o,k):Reflect.get(runtime,k),has:()=>true}))
afterEach(()=>{EventBus.emit("gamestate","idle");vi.restoreAllMocks()})
function arena(name:string,trait:string){
    const world=createCombatArena(),{scene}=world
    const emit=vi.fn(),startPersistent=vi.fn(),stopPersistent=vi.fn()
    const audio={emit,startPersistent,stopPersistent,movePersistent:vi.fn(),canHear:()=>true} as unknown as AudioDirector
    Object.assign(audio,{traits:new TraitAudio(audio,vi.fn())})
    Object.assign(scene,{events:new EventEmitter(),audioDirector:audio,combatClock:{nowMs:0}})
    const enemy=world.addEnemy(MonsterRegistry.create("zombie",scene),45,0)
    const hero=world.addPlayer(CharacterRegistry.create(name,scene,name))
    hero.target=enemy
    const t=TraitsRegistry.create(trait)
    t.activeComp=new Set(t.comp)
    t.getActiveStage()
    t.applyModifier(hero)
    return {...world,hero,enemy,t,emit,startPersistent,stopPersistent,cues:()=>emit.mock.calls.map(([k])=>k)}
}
it("Feral entra uma vez e sai naturalmente; morte interrompe sem expiração",()=>{
    const {hero,cues,stopPersistent}=arena("grok","Feral")
    hero.health=1
    hero.emit("damage-taken")
    hero.emit("damage-taken")
    hero.heal(hero.maxHealth,{source:"ally",healer:hero})
    hero.health=1
    hero.emit("damage-taken")
    hero.active=false
    hero.emit("died")
    expect(cues().filter(k=>k.startsWith("feral"))).toEqual(["feralEnter","feralExit","feralEnter"])
    expect(stopPersistent).toHaveBeenCalledTimes(2)
})
it("poção encerra efeito, voz e quadro Feral com uma única recuperação",async()=>{
    const {hero,scene}=arena("grok","Feral")
    const {director}=fixture()
    try{
        Object.assign(scene,{audioDirector:director})
        hero.setVisible(true)
        const normal=hero.traitScale
        const stats=()=>[hero.attackDamage,hero.attackSpeed,hero.maxHealth]
        const base=stats()
        hero.health=hero.maxHealth*FERAL_THREATENED_HEALTH_RATIO*.9
        hero.emit("damage-taken")
        await settle()
        const voices=()=>[...director.mixer!.voices].map(v=>v.key)
        expect(hero.traitScale).toBeGreaterThan(normal)
        expect(voices()).toContain("feralThreat")
        expect(director.traits.capture([hero])).toHaveLength(1)
        const credited=vi.fn()
        const boosted=stats()
        boosted.forEach((value,i)=>expect(value).toBeGreaterThan(base[i]))
        hero.once("healed",credited)
        expect(AdventureHealthPotion.consume(hero)).toBe("")
        expect(credited).not.toHaveBeenCalled()
        expect(stats()).toEqual(boosted)
        expect(isFeralThreatened(hero.health,hero.maxHealth)).toBe(false)
        expect(hero.traitScale).toBe(normal)
        expect(director.traits.capture([hero])).toEqual([])
        hero.heal(1,{source:"ally",healer:hero})
        expect(credited).toHaveBeenCalledOnce()
        stats().forEach((value,i)=>expect(value).toBeCloseTo(base[i]))
        await settle()
        expect(voices()).not.toContain("feralThreat")
        expect(voices().filter(k=>k==="feralExit")).toHaveLength(1)
    }finally{director.dispose();vi.unstubAllGlobals()}
})
it("nova ameaça após poção retoma a manifestação sem reaplicar atributos",()=>{
    const {hero,cues}=arena("grok","Feral")
    const wound=()=>{hero.health=hero.maxHealth*FERAL_THREATENED_HEALTH_RATIO*.9;hero.emit("damage-taken")}
    wound()
    const boosted=[hero.attackDamage,hero.attackSpeed,hero.maxHealth]
    expect(AdventureHealthPotion.consume(hero)).toBe("")
    wound()
    expect(hero.traitScale).toBeGreaterThan(1)
    expect([hero.attackDamage,hero.attackSpeed,hero.maxHealth]).toEqual(boosted)
    expect(cues().filter(k=>k.startsWith("feral"))).toEqual(["feralEnter","feralExit","feralEnter"])
})
it("recomposição com vida máxima aumentada não inventa ameaça após restaurar a proporção",async()=>{
    const {hero,scene,t,startPersistent,stopPersistent}=arena("grok","Feral")
    Object.assign(scene.audioDirector!,{life:{disposed:false}})
    scene.playerTeam.activeTraits=[t]
    const normal=hero.traitScale
    hero.setVisible(true)
    hero.maxHealth*=3
    hero.health=hero.maxHealth*FERAL_THREATENED_HEALTH_RATIO*.9
    const gear=new AdventureEquipment({} as never)
    gear.rebuild(hero)
    await settle()
    expect(isFeralThreatened(hero.health,hero.maxHealth)).toBe(true)
    expect(hero.traitScale).toBe(normal)
    expect(startPersistent).not.toHaveBeenCalled()
    expect(scene.audioDirector!.traits.capture([hero])).toEqual([])
    hero.emit("damage-taken")
    expect(hero.traitScale).toBeGreaterThan(normal)
    expect(scene.audioDirector!.traits.capture([hero])).toHaveLength(1)
    hero.maxHealth*=3
    hero.health=hero.maxHealth*FERAL_THREATENED_HEALTH_RATIO*.9
    gear.rebuild(hero)
    expect(scene.audioDirector!.traits.capture([hero])).toEqual([])
    await settle()
    expect(hero.traitScale).toBe(normal)
    expect(stopPersistent).toHaveBeenCalledOnce()
})
it("Sniper consome a proteção uma única vez",()=>{
    const {hero,enemy,cues}=arena("reno","Sniper")
    hero.takeDamage(hero.maxHealth*2,enemy,"true")
    expect(hero.active).toBe(true)
    hero.takeDamage(1,enemy,"true")
    expect(cues().filter(k=>k==="sniperEscape")).toHaveLength(1)
})
it("Incendiary só anuncia queimadura instalada, nunca pulsos nem alvo recusado",()=>{
    const {hero,enemy,cues}=arena("melisandre","Incendiary")
    enemy.health=enemy.maxHealth=100000
    const cast=()=>hero.regenMana(1000*hero.maxMana/hero.manaPerSecond)
    cast()
    const dot=[...enemy.statusEffects].find((e):e is Dot=>e instanceof Dot)!
    expect(dot.isActive).toBe(true)
    const hp=enemy.health
    dot.update(dot.duration)
    expect(enemy.health).toBeLessThan(hp)
    enemy.canBeTargeted=false
    cast()
    expect(cues().filter(k=>k==="incendiaryIgnite")).toHaveLength(1)
})
it("a queimadura conserva custo e dano com áudio ativo, silenciado ou ausente",async()=>{
    const {director}=fixture()
    async function run(mode:"enabled"|"muted"|"absent"){
        const {hero,enemy,scene}=arena("melisandre","Incendiary")
        Object.assign(scene,{audioDirector:mode==="absent"?undefined:director})
        audioSettings.update({muted:mode==="muted"},false)
        enemy.health=enemy.maxHealth=100000
        const before=enemy.health
        hero.regenMana(1000*hero.maxMana/hero.manaPerSecond)
        const dot=[...enemy.statusEffects].find((e):e is Dot=>e instanceof Dot)!
        dot.update(dot.duration)
        await settle()
        expect([...director.mixer!.voices].some(v=>v.key==="incendiaryIgnite")).toBe(mode==="enabled")
        return {mana:hero.mana,damage:before-enemy.health}
    }
    try{
        const enabled=await run("enabled")
        expect(enabled.damage).toBeGreaterThan(0)
        expect(await run("muted")).toEqual(enabled)
        expect(await run("absent")).toEqual(enabled)
    }finally{
        audioSettings.update({muted:false},false)
        director.dispose()
        vi.unstubAllGlobals()
    }
})
it("Zairon: só a criação beneficiada tem som; recusa e reaplicação são silenciosas",()=>{
    const {hero,scene,enemy,t,cues}=arena("zairon","Deatheater")
    scene.playerTeam.activeTraits=[t]
    const skeleton=MonsterRegistry.create("skeleton",scene)
    skeleton.master=hero
    const summon=vi.spyOn(Summon,"summon").mockReturnValueOnce(skeleton).mockReturnValueOnce(undefined)
    const cast=()=>hero.regenMana(1000*hero.maxMana/hero.manaPerSecond)
    hero.target=enemy
    cast()
    ;(hero as Necromancer).blessSkeleton(skeleton)
    cast()
    expect(summon).toHaveBeenCalledTimes(2)
    // graveRaise é o som da habilidade (S09); deathSummon, o complemento da sinergia.
    expect(cues()).toEqual(["deathSummon","graveRaise"])
})
it("resetTraits da Torre: Sinergizer, cópia, recálculo e reconstrução na mesma ação",async()=>{
    const {scene,playerTeam,addPlayer}=createCombatArena({state:"idle"})
    const play=vi.fn()
    const audio={play,life:{disposed:false},warmPanel:vi.fn(),warmTraits:vi.fn()} as unknown as AudioDirector
    const traits=new TraitAudio(audio,vi.fn())
    Object.assign(audio,{traits})
    Object.assign(scene,{audioDirector:audio,saveProgress:vi.fn(),canPrepare:()=>true})
    Object.assign(playerTeam,{resetTraits:PlayerTeam.prototype.resetTraits,saveCurrentCharacters:vi.fn()})
    const make=(id:string)=>addPlayer(CharacterRegistry.create("maximus",scene,id))
    const a=make("a")
    scene.playerTeam.resetTraits()
    traits.baseline(scene.playerTeam.activeTraits)
    make("b")
    scene.playerTeam.resetTraits()
    await Promise.resolve()
    expect(play).not.toHaveBeenCalled()
    const item=ItemRegistry.create({key:"sinergizer",trait:"Druid"},scene)
    a.equipItem(item)
    scene.playerTeam.resetTraits()
    scene.playerTeam.resetTraits()
    await Promise.resolve()
    expect(play.mock.calls.map(([k])=>k)).toEqual(["synergyOn"])
})
it("uma morte com dois Clerics e nenhuma alma de invocação",()=>{
    const {hero,scene,t,addPlayer,cues,enemy}=arena("melo","Cleric")
    const ally=addPlayer(CharacterRegistry.create("jacrost",scene,"c"))
    t.applyModifier(ally)
    hero.team.emit("died",enemy)
    hero.team.emit("died",{master:hero})
    expect(cues()).toEqual(["clericSouls"])
})
it("cura Holy só após recuperação e retorno sem segunda cura",()=>{
    const {hero,cues}=arena("melo","Holy")
    const plot={source:"Trait: Holy",healer:hero}
    hero.health=hero.maxHealth
    hero.heal(1,plot)
    expect(cues()).toEqual([])
    hero.health-=1
    hero.heal(1,plot)
    hero.revive(true)
    hero.revive()
    expect(cues()).toEqual(["holyMend","heal"])
})
it("Deatheater arma uma única marca, volta no prazo e não repete",()=>{
    const {hero,scene,cues}=arena("frank","Deatheater")
    const calls:(()=>void)[]=[]
    Object.assign(scene,{scheduleRoundCall:(_delay:number,cb:()=>void)=>{calls.push(cb);return {remove:vi.fn()}}})
    hero.active=false
    hero.emit("died")
    hero.emit("died")
    expect(cues()).toEqual(["deathMark"])
    calls[0]()
    expect(hero.active).toBe(true)
    expect(cues()).toEqual(["deathMark","deathRebirth"])
})
it("Aventura: o retorno visível conserva a identidade da marca durante o recálculo",()=>{
    const {hero,t,emit,cues}=arena("frank","Deatheater")
    Object.assign(hero,{adventureCombat:{used:false,revival:0}})
    t.applyModifier(hero)
    hero.active=false
    hero.emit("died")
    hero.setVisible(false)
    t.applyModifier(hero)
    const visible:boolean[]=[]
    emit.mockImplementation(()=>visible.push(hero.visible))
    hero.emit("adventure-revive")
    hero.emit("adventure-revive")
    expect(cues()).toEqual(["deathMark","deathRebirth"])
    expect(visible).toEqual([true])
    expect(emit.mock.calls[0][5]).toBeGreaterThan(0)
    expect(emit.mock.calls[1][5]).toBe(emit.mock.calls[0][5])
})
it("duas reconjurações alimentadas por regeneração, cancelamento congelado",()=>{
    const {hero,scene,cues}=arena("melo","Sorcerer")
    const calls:(()=>void)[]=[]
    Object.assign(scene,{scheduleRoundCall:(_delay:number,cb:()=>void)=>{calls.push(cb);return {remove:vi.fn()}}})
    const starts:number[]=[],cast=hero.startCastingAbility.bind(hero)
    vi.spyOn(hero,"startCastingAbility").mockImplementation(()=>{starts.push(hero.mana);cast()})
    for(let i=0;i<3;i++){
        const duration=1000*(hero.maxMana-hero.mana)/hero.manaPerSecond
        hero.regenMana(duration*.99)
        expect(starts).toHaveLength(i)
        hero.regenMana(duration*.02)
        expect(starts[i]).toBe(hero.maxMana)
        expect(hero.mana).toBe(0)
        expect(cues().filter(k=>k==="sorcererEcho")).toHaveLength(i)
        if(i===2)Object.assign(hero,{frozen:true})
        calls[i]()
    }
    expect(cues().filter(k=>k==="sorcererEcho")).toHaveLength(2)
})
