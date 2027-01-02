import {expect,it,vi} from "vitest"
import {nest} from "../support/filomena"
import {AdventureCombatState,DISENGAGE_MS} from "../../src/game/systems/Adventure/AdventureCombatState"
import {characterDetails} from "../../src/game/systems/Adventure/AdventureCharacterPresentation"
import {FilomenaPoison} from "../../src/game/objects/StatusEffect/FilomenaPoison"

it("Catedral exige mira inicial, mas alcança o grupo atrás da cobertura",()=>{
    const {scene,u,enemy,add}=nest(),guard=add(),minion=add(350),wall=add(80),neighbor=add(81)
    Object.defineProperty(scene,"usesBoard",{value:false})
    Object.assign(u,{control:{clearLine:(_:unknown,t:unknown)=>t!==wall,ritesCandidate:(t:unknown)=>t!==guard}})
    for(const t of [enemy,guard,wall,neighbor])Object.assign(t,{control:{encounterGroup:t===neighbor?"other":"boss"}})
    minion.master=enemy
    wall.visible=false
    u.setPoints(100)
    u.target=wall
    expect(u.canStartAbility()).toBe(false)
    u.target=enemy
    const hp=wall.health
    expect(u.castAbility()).toBe(true)
    expect([...u.web!.members]).toEqual([enemy,guard,minion,wall])
    expect(wall.health).toBeLessThan(hp)
    expect(wall.rooted).toBe(true)
    expect([...wall.statusEffects].some(e=>e instanceof FilomenaPoison)).toBe(true)
    expect(neighbor.health).toBe(neighbor.maxHealth)
    expect(neighbor.rooted).toBe(false)
})
it("expira pelo relógio da personagem mesmo com a cena em combate",()=>{
    const {scene,u}=nest()
    const expire=vi.fn(),state=new AdventureCombatState(u,expire)
    state.engage()
    u.setPoints(105)
    u.health=u.maxHealth*.4
    expect(characterDetails(u).points).toBe(105)
    scene.combatClock.advance(DISENGAGE_MS)
    state.advance()
    expect(expire).toHaveBeenCalledOnce()
    expect(u.evolution.points).toBe(0)
    expect(u.health/u.maxHealth).toBeCloseTo(.4)
    expect(scene.state).toBe("fighting")
})
