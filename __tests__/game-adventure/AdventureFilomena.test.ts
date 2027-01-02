import {expect,it,vi} from "vitest"
import {nest} from "../support/filomena"
import {AdventureCombatState,DISENGAGE_MS} from "../../src/game/systems/Adventure/AdventureCombatState"
import {characterDetails} from "../../src/game/systems/Adventure/AdventureCharacterPresentation"
import {victims} from "../../src/game/creature/classes/filomena/FilomenaRules"

it("Catedral respeita grupo da mestra, cobertura e encontro vizinho",()=>{
    const {scene,u,enemy,add}=nest(),guard=add(),minion=add(350),wall=add(80),neighbor=add(81)
    Object.defineProperty(scene,"usesBoard",{value:false})
    Object.assign(u,{control:{clearLine:(_:unknown,t:unknown)=>t!==wall}})
    for(const t of [enemy,guard,wall,neighbor])Object.assign(t,{control:{encounterGroup:t===neighbor?"other":"boss"}})
    minion.master=enemy
    expect(victims(u,enemy,3)).toEqual([enemy,guard,minion])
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
