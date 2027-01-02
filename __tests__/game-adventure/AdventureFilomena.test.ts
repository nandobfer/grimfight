import {expect,it,vi} from "vitest"
import {nest} from "../support/filomena"
import {AdventureCombatState,DISENGAGE_MS} from "../../src/game/systems/Adventure/AdventureCombatState"
import {characterDetails} from "../../src/game/systems/Adventure/AdventureCharacterPresentation"
import {FilomenaPoison} from "../../src/game/objects/StatusEffect/FilomenaPoison"
const {DungeonLayout,tile,world}=await import("../../src/game/systems/Adventure/Dungeon/DungeonGenerator")
const {DungeonGeometry}=await import("../../src/game/systems/Adventure/Dungeon/DungeonGeometry")
const {DungeonVisibility,fogSize}=await import("../../src/game/systems/Adventure/Dungeon/DungeonVisibility")
const {AdventureFilomenaCathedral}=await import("../../src/game/systems/Adventure/Heroes/AdventureFilomenaCathedral")
const {AdventureEnemy}=await import("../../src/game/systems/Adventure/AdventureEnemy")
const {AdventureEnemySimulation}=await import("../../src/game/systems/Adventure/AdventureEnemySimulation")
const {AdventureEncounter}=await import("../../src/game/systems/Adventure/AdventureEncounter")
const {DungeonNavigation}=await import("../../src/game/systems/Adventure/Dungeon/DungeonNavigation")
const {SilkRoot}=await import("../../src/game/objects/StatusEffect/SilkRoot")

it.each(["recuo","perseguição"])("raiz da Caçadora interrompe %s até expirar",mode=>{
    const {scene,u,enemy,add}=nest(),archer=add()
    const map=new DungeonLayout(14,9,0)
    map.carve(1,1,12,7)
    const group=new AdventureEnemySimulation(),nav=new DungeonNavigation(new DungeonGeometry(map))
    const origin={x:360,y:256}
    Object.assign(scene,{combatProximity:{queryAvoidanceNeighbors:()=>[]}})
    u.setPosition(260,256)
    enemy.setPosition(320,256)
    archer.setPosition(origin.x,origin.y)
    archer.attackRange=mode==="recuo"?5:1
    const ctrl=new AdventureEnemy(archer,new AdventureEncounter("room","caster"),u,nav,
        {id:"guard",name:archer.name,origin,patrol:[origin],seed:1},group)
    archer.control=ctrl
    group.update(u)
    ctrl.decide()
    expect(archer.body.velocity.x*(mode==="recuo"?1:-1)).toBeGreaterThan(0)
    u.setPoints(20)
    expect(u.castAbility()).toBe(true)
    const root=[...archer.statusEffects].find(e=>e instanceof SilkRoot)!
    expect(archer.body.velocity.x).toBe(0)
    const attack=vi.spyOn(archer,"startAttack").mockImplementation(()=>{})
    const dt=root.duration/20
    for(let i=0;i<20;i++){
        ctrl.decide()
        const v=archer.body.velocity
        archer.setPosition(archer.x+v.x*dt/1000,archer.y+v.y*dt/1000)
        expect([archer.x,archer.y]).toEqual([origin.x,origin.y])
        scene.combatClock.advance(dt)
        root.update(dt)
    }
    expect(attack.mock.calls.length>0).toBe(mode==="recuo")
    expect(archer.rooted).toBe(false)
    ctrl.decide()
    expect(archer.body.velocity.x*(mode==="recuo"?1:-1)).toBeGreaterThan(0)
})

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
