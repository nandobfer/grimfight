import { it, expect, vi, afterEach } from "vitest"
const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis, { Phaser: createPhaserRuntimeStub() }).Phaser
})
vi.mock(
    "phaser",
    () =>
        new Proxy(
            { __esModule: true },
            {
                get: (o, k) => (k === "default" ? runtime : k in o ? Reflect.get(o, k) : Reflect.get(runtime, k)),
                has: () => true,
            },
        ),
)
import { createCombatArena } from "../support/combatArena"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { Arrow } from "../../src/game/objects/Projectile/Arrow"
import { LAHERCE_VOLLEY_ARROWS } from "../../src/game/creature/classes/LaherceVolley"
import { EventBus } from "../../src/game/tools/EventBus"
import { Freeze } from "../../src/game/objects/StatusEffect/Freeze"
import { WoodlandBind } from "../../src/game/objects/StatusEffect/WoodlandBind"
import { Hot } from "../../src/game/objects/StatusEffect/Hot"
import { ChainLightning } from "../../src/game/systems/ChainLightning/ChainLightning"
import { AdventureCombatEvents } from "../../src/game/systems/Adventure/Multiplayer/AdventureCombatEvents"
import { collectedGold } from "../../src/game/systems/Adventure/Multiplayer/AdventureEconomyReplication"
import type { AdventureSession } from "../../src/game/systems/Adventure/Multiplayer/AdventureSession"
import { AdventureEconomy } from "../../src/game/systems/Adventure/Economy/AdventureEconomy"
import { AdventureLoot } from "../../src/game/systems/Adventure/Economy/AdventureLoot"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { profiles,profile } from "../../src/game/systems/Audio/CombatAudioProfiles"
import { announce } from "../../src/game/systems/Audio/CombatAudio"
import { applyStrikeImpact } from "../../src/game/systems/MonsterAttacks/StrikeResolver"

afterEach(()=>{ EventBus.emit("gamestate","idle") })

function arena() {
    const world = createCombatArena()
    const { scene } = world
    const emit = vi.fn(),
        play = vi.fn()
    Object.assign(scene, { audioDirector: { emit, play, canHear: () => true } })
    const enemy = world.addEnemy(MonsterRegistry.create("zombie", scene), 50, 20)
    enemy.health = 100000
    const hero = (name: string) => {
        const u = world.addPlayer(CharacterRegistry.create(name, scene, name))
        u.target = enemy
        return u
    }
    return { ...world, hero, enemy, emit, play, cues: () => emit.mock.calls.map(([k]) => k) }
}

it("Maximus manifesta e absorve; Megumin separa contato de fogo e explosão", () => {
    const { hero, cues, enemy, resolveProjectiles } = arena()
    const knight = hero("maximus")
    knight.castAbility()
    knight.takeDamage(1, enemy, "normal")
    expect(cues()).toEqual(["block", "absorb"])
    const mage = hero("megumin")
    mage.landAttack()
    resolveProjectiles()
    const before = enemy.health
    mage.castAbility()
    expect(enemy.health).toBeLessThan(before)
    expect(cues().slice(2)).toEqual(["fireball", "fireHit", "explosion"])
})

it("Laherce solta a salva uma vez e libera os ouvintes de todas as flechas após contato", () => {
    const { hero, cues, emit, resolveProjectiles } = arena()
    const archer = hero("laherce")
    const before=EventBus.listenerCount("gamestate")
    archer.castAbility()
    expect(EventBus.listenerCount("gamestate")).toBe(before+LAHERCE_VOLLEY_ARROWS)
    expect(cues()).toEqual(["arrow"])
    expect(emit.mock.calls[0][3]).toBe(true)
    resolveProjectiles()
    expect(cues().slice(1)).toEqual(Array.from({length:LAHERCE_VOLLEY_ARROWS},()=>expect.stringMatching(/^(arrowHit|critical-pierce-flesh)$/)))
    expect(EventBus.listenerCount("gamestate")).toBe(before)
})

it("cura exige vida recuperada e morte acompanha o golpe letal",()=>{
    const {hero,cues,enemy}=arena()
    const u=hero("maximus")
    u.health=u.maxHealth
    u.heal(1)
    expect(cues()).toEqual([])
    u.health-=1
    u.heal(1)
    u.takeDamage(u.maxHealth*10,enemy,"true")
    expect(cues()).toEqual(["heal","death"])
})

it("classifica todo o elenco e as formas sem consultar armadura",()=>{
    for(const name of [...CharacterRegistry.getAllRegistered(),...MonsterRegistry.names()]){
        expect(profiles.has(name),name).toBe(true)
        expect(!!profile({name}).weapon,name).toBe(!["saulo","dranho"].includes(name))
    }
    expect(profile({name:"helyna",druidForm:"human"}).weapon).toBe("bow")
    expect(profile({name:"helyna",druidForm:"cat"},"attacking2").weapon).toBe("bite")
    expect(profile({name:"helyna",druidForm:"bear"}).weapon).toBe("claw")
})

it("separa preparação, execução e contato no quadro real, inclusive com interrupção",()=>{
    const {hero,enemy,cues,playAnimation}=arena()
    const u=hero("grok")
    const before=enemy.health
    u.startAttack()
    expect(cues()).toEqual(["ready-axe"])
    expect(enemy.health).toBe(before)
    playAnimation(u)
    expect(cues()).toEqual(["ready-axe","release-axe",expect.stringMatching(/^(hit|critical)-cut-flesh$/)])
    expect(enemy.health).toBeLessThan(before)
    u.startAttack()
    u.frozen=true
    playAnimation(u)
    expect(cues().slice(3)).toEqual(["ready-axe"])
})

it("separa cura recorrente, controle e dissipação natural de limpeza",()=>{
    const {hero,enemy,cues}=arena()
    const u=hero("chichi")
    u.health-=15
    const hot=new Hot({user:u,target:u,duration:100,value:4,valueType:"perTick",tickRate:25,abilityName:"test"})
    hot.start()
    hot.update(1)
    hot.expire()
    const root=new WoodlandBind(enemy,u,"root",100)
    root.start()
    root.update(root.duration)
    const web=new WoodlandBind(enemy,u,"web",100)
    web.start()
    web.expire()
    expect(cues()).toEqual(["pulse","root","fade","web"])
})

it("bolha confirma uma ruptura antes dos pulsos e Freud não duplica o contato",()=>{
    const {hero,enemy,cues,resolveProjectiles}=arena()
    const u=hero("lucio")
    u.landAttack()
    resolveProjectiles()
    for(const status of enemy.statusEffects) status.update(1000)
    expect(cues()).toEqual(["release-staff","cloud"])
    const knife=hero("freud")
    vi.spyOn(knife,"tryCrit").mockReturnValue(true)
    knife.landAttack()
    resolveProjectiles()
    expect(cues().slice(2)).toEqual(["release-throw","critical-crush-flesh"])
})

it("invocação exige sprite observado do mesmo dono e vítima válida na réplica",()=>{
    const {hero,enemy,scene,play}=arena()
    const u=hero("dranho")
    enemy.visible=u.visible=true
    const visible=vi.fn((id:string,owner:number)=>id==="summon:1" && owner===0)
    const replica=new AdventureCombatEvents(scene,{host:false} as AdventureSession,[u,enemy],new Map(),vi.fn(),()=>1,visible)
    const event={action:"action",event:"hit-cut-flesh",index:0,world:2,seq:1,point:{x:enemy.x,y:enemy.y},victim:1,summon:"summon:1",occurrence:9}
    replica.revealAudio(2,new Set([u,enemy]))
    replica.receive(event)
    replica.receive(event)
    replica.receive({...event,seq:2,summon:"summon:2"})
    replica.receive({...event,seq:3,victim:99})
    replica.receive({...event,seq:4,occurrence:NaN})
    expect(play).toHaveBeenCalledExactlyOnceWith(event.event,event.point,u,false,{victim:enemy,occurrence:9})
    replica.dispose()
})

it("Vania solta pela besta e confirma um contato por virote, inclusive o de prata",()=>{
    const {hero,cues,resolveProjectiles}=arena()
    const u=hero("vania")
    Object.assign(u,{anims:{currentAnim:{key:"vania-attacking1-right"}}})
    for(let shot=0;shot<3;shot++){
        u.landAttack()
        expect(cues().at(-1)).toBe("release-crossbow")
        resolveProjectiles()
        expect(cues().at(-1)).toMatch(/^(critical|hit)-pierce-flesh$/)
    }
    expect(cues()).toHaveLength(6)
})

it("só uma morte por vida e outra depois de reviver",()=>{
    const {hero,enemy,cues}=arena()
    const u=hero("maximus")
    hero("chichi")
    u.takeDamage(u.health+1,enemy,"true")
    u.revive()
    u.takeDamage(u.health+1,enemy,"true")
    expect(cues().filter(k=>k==="death")).toHaveLength(2)
})

it("distingue bloqueio, proteção parcial, crítico e roubo de vida na resolução real",()=>{
    const {hero,enemy,cues}=arena()
    const u=hero("grok")
    enemy.armor=100
    u.armorPenetration=0
    enemy.takeDamage(10,u,"normal",false,true,"Attack","basic-attack")
    enemy.armor=0
    enemy.shield=2
    const before=enemy.health
    enemy.takeDamage(10,u,"true",true,true,"Attack","basic-attack")
    expect(enemy.shield).toBe(0)
    expect(enemy.health).toBe(before-8)
    u.lifesteal=10
    u.health-=10
    enemy.takeDamage(10,u,"true",true,true,"Attack","basic-attack")
    expect(cues()).toEqual(["block","breach","critical-cut-flesh","drain"])
})

it("projétil rejeitado durante proteção não antecipa contato",()=>{
    const {hero,enemy,cues,resolveProjectiles}=arena()
    const u=hero("laherce")
    u.landAttack()
    vi.spyOn(enemy,"isInvulnerable","get").mockReturnValue(true)
    const before=enemy.health
    resolveProjectiles()
    expect(enemy.health).toBe(before)
    expect(cues()).toEqual(["arrow"])
})

it("só conta esquiva ao sair da área anunciada",()=>{
    const {hero,enemy,cues}=arena()
    const u=hero("frank")
    const strike={kind:0,shape:"circles" as const,angle:0,points:[{x:enemy.x,y:enemy.y}],origin:u,length:0,radius:20,duration:500,remaining:500}
    announce(u,strike,[enemy])
    enemy.x+=100
    const roll=vi.fn(()=>({value:1,crit:false}))
    const policy={type:"normal" as const,roll,accepts:()=>true}
    applyStrikeImpact(u,strike,[enemy],policy)
    applyStrikeImpact(u,strike,[enemy],policy)
    expect(roll).not.toHaveBeenCalled()
    expect(cues()).toEqual(["ready-fist","evade"])
})

it("restaura uma flecha sem um novo disparo", () => {
    const { hero, cues, scene } = arena()
    const saved = new Arrow(scene, 0, 0, hero("laherce"))
    saved.resumeFlight(0, 0, 0)
    expect(cues()).toEqual([])
    saved.destroy()
})

it("protege a camada compartilhada de gelo e emite uma descarga por corrente", () => {
    const { hero, cues, enemy, scene, addEnemy } = arena()
    const jadis = hero("jadis")
    const first = new Freeze(enemy, jadis, 100)
    const last = new Freeze(enemy, jadis, 200)
    first.start()
    last.start()
    first.expire()
    expect(cues()).toEqual(["freeze"])
    last.update(last.duration)
    addEnemy(MonsterRegistry.create("zombie", scene), 65, 20)
    ChainLightning.strike(hero("statikk"), enemy, { limit: 2, ratio: 0.5, source: "chain", damage: 1 })
    expect(cues()).toEqual(["freeze", "shatter", "lightning"])
})

it("toca o disparo já visível mesmo perdendo os próximos quadros de estado", () => {
    const { scene, enemy, play } = arena()
    const replica = new AdventureCombatEvents(scene, { host: false } as AdventureSession, [enemy], new Map(), vi.fn())
    const event = { action: "action", event: "arrow", index: 0, seq: 1, world: 2, point: { x: 50, y: 20 } }
    const clock = vi.spyOn(performance, "now").mockReturnValue(0)
    try {
        enemy.visible = true
        const observed = new Set([enemy])
        replica.revealAudio(1, observed)
        replica.receive(event)
        expect(play).toHaveBeenCalledOnce()
        replica.receive(event)
        clock.mockReturnValue(1000)
        replica.revealAudio(8, observed)
        expect(play).toHaveBeenCalledOnce()

        const sight = vi.spyOn(scene.audioDirector!, "canHear").mockReturnValue(false)
        replica.receive({ ...event, seq: 2, world: 9 })
        expect(sight).toHaveBeenCalledWith(enemy, event.point)
        expect(play).toHaveBeenCalledOnce()
        sight.mockReturnValue(true)
        replica.revealAudio(9, observed)
        expect(play).toHaveBeenCalledTimes(2)
    } finally {
        clock.mockRestore()
        replica.dispose()
    }
})

it("a réplica rejeita duplicatas, eventos ocultos e coordenadas inválidas", () => {
    const { scene, enemy, play } = arena()
    const replica = new AdventureCombatEvents(scene, { host: false } as AdventureSession, [enemy], new Map(), vi.fn())
    const event = { action: "action", event: "arrow", volley: true, index: 0, seq: 1, world: 2, point: { x: 50, y: 20 } }
    enemy.visible = false
    replica.receive(event)
    replica.receive(event)
    replica.revealAudio(1, new Set())
    expect(play).not.toHaveBeenCalled()
    enemy.visible = true
    replica.revealAudio(2, new Set([enemy]))
    enemy.visible = false
    replica.receive({ ...event, seq: 2, world: 3 })
    replica.revealAudio(3, new Set())
    enemy.visible = true
    replica.receive({ ...event, seq: 3, point: { x: NaN, y: 0 } })
    replica.receive({ ...event, seq: 4, event: "gold" })
    enemy.visible = false
    replica.receive({...event, seq:5, world:4})
    replica.resetAudio(4)
    enemy.visible = true
    replica.revealAudio(4, new Set([enemy]))
    const clock = vi.spyOn(performance, "now").mockReturnValue(0)
    enemy.visible = false
    replica.receive({...event, seq:6, world:5})
    clock.mockReturnValue(1000)
    enemy.visible = true
    replica.revealAudio(5, new Set([enemy]))
    clock.mockRestore()
    expect(play).toHaveBeenCalledExactlyOnceWith("arrow", event.point, enemy, true, {victim:undefined})
    replica.receive({...event,seq:7,world:6,event:"arrowHit",victim:0})
    replica.revealAudio(6,new Set([enemy]))
    expect(play).toHaveBeenLastCalledWith("arrowHit",event.point,enemy,false,{victim:enemy})
    replica.dispose()
})

it("ouro acumulado e dividido só toca em recibo incremental novo",()=>{
    expect(collectedGold({revision:2,share:1},1)).toBe(true)
    expect(collectedGold({revision:2,share:0,pooled:true},1)).toBe(true)
    expect(collectedGold({revision:2,share:0,pooled:true},2)).toBe(false)
    expect(collectedGold({revision:2},1)).toBe(false)
    expect(collectedGold({revision:2,share:1,full:true},1)).toBe(false)
})

it("a disputa de baú concede somente um recibo", () => {
    const loot = new AdventureLoot({ size: "medium", floor: 1, seed: 42, theme: "dark-dungeon" }, ItemRegistry)
    const economy = new AdventureEconomy(loot, new Map([["chest", "treasure"]]), ["a", "b"])
    const access = { position: { x: 0, y: 0 }, near: () => true, place: () => ({ x: 0, y: 0 }) }
    const receipts = [{}, {}]
    for (const [i, id] of ["a", "b"].entries()) economy.run(id, 1, { op: "use", id: "chest" }, access, receipts[i])
    expect(receipts).toEqual([{ openedChest: true }, {}])
})
