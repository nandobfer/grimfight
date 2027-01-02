import {expect,it,vi} from "vitest"
import {nest} from "../support/filomena"
import {AdventureCombatState,DISENGAGE_MS} from "../../src/game/systems/Adventure/AdventureCombatState"
import {characterDetails} from "../../src/game/systems/Adventure/AdventureCharacterPresentation"
import {FilomenaPoison} from "../../src/game/objects/StatusEffect/FilomenaPoison"
const {DungeonLayout,tile,world}=await import("../../src/game/systems/Adventure/Dungeon/DungeonGenerator")
const {DungeonGeometry}=await import("../../src/game/systems/Adventure/Dungeon/DungeonGeometry")
const {DungeonVisibility,fogSize}=await import("../../src/game/systems/Adventure/Dungeon/DungeonVisibility")
const {AdventureFilomenaCathedral}=await import("../../src/game/systems/Adventure/Heroes/AdventureFilomenaCathedral")

it("recorta sala e corredor pelo piso observado, sem memória, porta ou sala vizinha",()=>{
    const map=new DungeonLayout(10,6,0)
    map.carve(1,2,8,1)
    map.rooms.push({id:0,x:2,y:2,area:{x:1,y:2,width:3,height:1},role:"chefe"})
    map.doors.push({id:0,x:6*tile,y:2*tile,width:tile,height:tile,gate:false})
    const sight=new DungeonVisibility(new DungeonGeometry(map))
    sight.visibleFloors.push(21,22,23,24,25,26,27)
    sight.floorView.fill(-1)
    sight.floorMemory.fill(-1)
    sight.floorView.fill(0,22*fogSize,23*fogSize)
    sight.floorView.fill(1,23*fogSize,24*fogSize)
    const g={clear:vi.fn().mockReturnThis(),fillStyle:vi.fn(),fillRect:vi.fn()}
    const draw=(x:number)=>new AdventureFilomenaCathedral(sight,world({x,y:2})).clip(g as unknown as Phaser.GameObjects.Graphics)
    draw(2)
    expect(g.fillRect.mock.calls).toEqual([[tile,2*tile,tile,tile],[3*tile,2*tile,tile/fogSize,tile]])
    g.fillRect.mockClear()
    draw(4)
    expect(g.fillRect.mock.calls.map(c=>c[0])).toEqual([4*tile,5*tile])
})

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
