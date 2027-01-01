import { it, expect, vi } from "vitest"
import { arena, duel } from "../support/abel"
import { AdventureController } from "../../src/game/systems/Adventure/AdventureController"
import { AdventureHealthPotion as Potion } from "../../src/game/systems/Adventure/Economy/AdventureHealthPotion"
import { projectStats } from "../../src/game/systems/Adventure/Economy/AdventureEquipment"
import { AdventureCompanion } from "../../src/game/systems/Adventure/Party/AdventureCompanion"
import { AdventureEncounter } from "../../src/game/systems/Adventure/AdventureEncounter"
import type { DungeonNavigation } from "../../src/game/systems/Adventure/Dungeon/DungeonNavigation"
import { AdventureInventoryHud } from "../../src/game/ui/Adventure/AdventureInventoryHud"
import { AdventurePanel } from "../../src/game/ui/Adventure/AdventurePanel"
import { AdventureInventoryPanel } from "../../src/game/ui/Adventure/AdventureInventoryPanel"
import { EventBus } from "../../src/game/tools/EventBus"
import { AdventureEconomy, type Action } from "../../src/game/systems/Adventure/Economy/AdventureEconomy"
import { AdventureLoot } from "../../src/game/systems/Adventure/Economy/AdventureLoot"
import { potionTarget } from "../../src/game/systems/Adventure/Economy/AdventureItemTargets"
import type { AdventureEconomyReplication, EconomyView } from "../../src/game/systems/Adventure/Multiplayer/AdventureEconomyReplication"
import type { AdventureParty } from "../../src/game/systems/Adventure/Party/AdventureParty"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"

it("arrasta uma poção ao retrato de Abel com vida cheia e concede o escudo previsto", () => {
    const { a, scene } = arena()
    const loot = new AdventureLoot({ theme:"dark-dungeon", size:"small", seed:42, floor:1 }, ItemRegistry)
    const authority = new AdventureEconomy(loot, new Map(), ["p"])
    const wallet = authority.players.get("p")!
    const potion = { id:"p1", key:Potion.key }, spare = { id:"p2", key:Potion.key }
    wallet.inventory.push(potion, spare)
    authority.panels.set("p", "bag")
    const ally = (id?: string) => id === a.id ? a : undefined
    const party = { view:{ rows:[{id:a.id}] }, ally } as unknown as AdventureParty
    const submit = vi.fn((action: Action) => authority.run("p", 1, action, {
        position:a, near:()=>true, place:p=>p, patient:ally,
    }))
    const canvas = Object.assign(new EventTarget(), {
        getBoundingClientRect: () => ({left:0, top:0, width:800, height:600}),
        setPointerCapture: vi.fn(), hasPointerCapture: () => false,
    })
    const display = () => ({
        visible:true, width:40, add:vi.fn(), each:vi.fn(), destroy:vi.fn(),
        setVisible(value:boolean) { this.visible = value; return this },
        setDepth(){return this}, setScrollFactor(){return this}, setDisplaySize(){return this},
        setOrigin(){return this}, setScale(){return this}, setPosition(){return this},
        sendToBack:vi.fn(), setAlpha(){return this},
        setTexture(){return this}, clear(){return this}, lineStyle(){return this}, strokeRoundedRect(){return this},
    })
    Object.assign(scene, {
        game:{ canvas }, cameras:{ main:{ worldView:{x:0,y:0,width:800,height:600} } },
        scale:{width:800,height:600,on:vi.fn(),off:vi.fn()},
    })
    Object.assign(scene.add, {container:display, image:display, graphics:display, text:display})
    const events = new EventTarget()
    vi.stubGlobal("window", events)
    vi.stubGlobal("document", new EventTarget())
    const tooltip = vi.spyOn(AdventurePanel.prototype,"tooltip").mockImplementation(() => {})
    const draw = vi.spyOn(AdventureInventoryPanel.prototype,"draw").mockImplementation(() => {})
    let hud: AdventureInventoryHud | undefined
    try {
        hud = new AdventureInventoryHud(scene, { nextSequence:1, submit } as unknown as AdventureEconomyReplication)
        hud.model.sync({
            wallet, panel:"bag", targetAt:(x:number,y:number,id?:string)=>potionTarget(scene,party,x,y,id),
        } as EconomyView)
        EventBus.emit("adventure-view", {phase:"playing", hp:a.health})
        expect(hud.opened).toBe(true)
        hud.zones.push({name:"bag:0",x:0,y:0,width:40,height:40,item:potion})
        hud.hudAt = x => x >= 600 ? {name:"portrait",ally:a.id,x:600,y:0,width:40,height:40} : undefined
        const pointer = (type:string, clientX:number) => Object.assign(new Event(type), {
            clientX, clientY:20, pointerId:1, pointerType:"mouse", button:0, isPrimary:true,
        })
        expect(a.health).toBe(a.maxHealth)
        const before = a.shield, expected = a.shieldGrant(Potion.dose(a))
        expect(expected).toBeGreaterThan(0)
        canvas.dispatchEvent(pointer("pointerdown",20))
        events.dispatchEvent(pointer("pointermove",620))
        expect(hud.dragging).toBe(true)
        expect(hud.hint).toBe(`Proteger Abel · +${Math.ceil(expected)} de escudo`)
        expect(wallet.inventory).toHaveLength(2)
        expect(a.shield).toBe(before)
        events.dispatchEvent(pointer("pointerup",620))
        expect(submit).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({op:"drink",id:potion.id,target:a.id}))
        expect(a.health).toBe(a.maxHealth)
        expect(a.shield - before).toBeCloseTo(expected)
        expect(wallet.inventory).toEqual([spare])
    } finally {
        hud?.dispose()
        draw.mockRestore()
        tooltip.mockRestore()
        vi.unstubAllGlobals()
    }
})

it.each(["manual", "automático", "companheiro"])("prioriza Penitência sob ataque contínuo: %s", mode => {
    const {a,b,z,s,scene,step,until} = duel()
    const encounter = new AdventureEncounter("run","p")
    z.x = a.x + 12
    s.x = a.x + 1000
    if (mode === "companheiro") {
        Object.assign(scene, {combatProximity:{queryCircle:()=>[z]}, combatClock:{nowMs:0,frameDeltaMs:16}})
        const ai = new AdventureCompanion(a,encounter,{geo:[]} as unknown as DungeonNavigation,0)
        a.control = ai
        ai.leader = b
        a.moveLocked = true
        ai.warn({kind:0,origin:a,points:[a],angle:0,radius:50,length:0,duration:500,remaining:500})
        a.mana = a.maxMana
        step()
        expect(ai.state).toBe("Esquivando")
        ai.warn()
        a.moveLocked = false
    } else {
        const controller = new AdventureController(a,encounter,[])
        a.control = controller
        encounter.submit({encounterId:"run",playerId:"p",sequence:1,moveX:0,moveY:0,aimX:mode==="manual"?1:0,aimY:0})
        controller.prepare({x:-300,y:-300,width:600,height:600},"abel")
        z.x += 1000
        a.mana = a.maxMana
        step()
        expect(a.target).toBeUndefined()
        z.x -= 1000
    }
    expect(a.mana).toBe(a.maxMana)
    const cast = vi.fn()
    a.on("cast",cast)
    step()
    expect(a.target).toBe(z)
    expect(a.casting).toBe(true)
    expect(a.mana).toBe(0)
    const hp = z.health
    until(() => !a.empowered)
    expect(z.health).toBeLessThan(hp)
    until(() => a.mana === a.maxMana)
    expect(a.attacking).toBe(true)
    until(() => a.casting)
    expect(cast).toHaveBeenCalledTimes(2)
    expect(a.target).toBe(z)
})

it("o companheiro só consagra com alvo elegível e não atravessa a parede na área", () => {
    const {a,b,z,s} = arena()
    const geo = [{x:40,y:-30,width:5,height:60}]
    const ai = new AdventureCompanion(a,new AdventureEncounter("run","p"),{geo} as unknown as DungeonNavigation,0)
    a.control = ai
    ai.leader = b
    const before = s.health
    s.x = 60
    a.target = s
    a.gainMana(a.maxMana)
    expect(a.empowered).toBe(false)
    a.target = z
    a.gainMana(a.maxMana)
    expect(a.empowered).toBe(true)
    a.emit("animationcomplete")
    a.attacking = true
    ai.beginAttack(z)()
    expect(a.empowered).toBe(false)
    expect(s.health).toBe(before)
})

it("aceita a poção cheia e entre lutas, mantendo os atributos projetados", () => {
    const {a} = arena()
    for (const hp of [a.maxHealth, a.maxHealth - 1, 1]) {
        a.health = hp
        const expected = a.shield + a.shieldGrant(Potion.dose(a))
        expect(Potion.consume(a)).toBe("")
        expect(a.shield).toBeCloseTo(expected)
        expect(a.health).toBe(hp)
        expect(projectStats(a, [], {}).abilityPower).toBeCloseTo(a.abilityPower)
    }
    a.active = false
    expect(Potion.consume(a)).toBeTruthy()
})
