import {expect,it,vi} from "vitest"
import {battle} from "../support/godric"
import {AdventureController} from "../../src/game/systems/Adventure/AdventureController"
import {AdventureEncounter} from "../../src/game/systems/Adventure/AdventureEncounter"
import {AdventureCompanion} from "../../src/game/systems/Adventure/Party/AdventureCompanion"
import {DungeonLayout} from "../../src/game/systems/Adventure/Dungeon/DungeonGenerator"
import {DungeonGeometry} from "../../src/game/systems/Adventure/Dungeon/DungeonGeometry"
import {DungeonNavigation} from "../../src/game/systems/Adventure/Dungeon/DungeonNavigation"
import {AdventureEquipment} from "../../src/game/systems/Adventure/Economy/AdventureEquipment"
import {AdventureLoot} from "../../src/game/systems/Adventure/Economy/AdventureLoot"
import {ItemRegistry} from "../../src/game/systems/Items/ItemRegistry"
import {DivineFervor} from "../../src/game/objects/StatusEffect/DivineFervor"
import {FireEmpowerment} from "../../src/game/objects/StatusEffect/FireEmpowerment"

it("rebuilds both enchantments once after equipment changes",()=>{
    const {u,add,cast}=battle()
    const gear=new AdventureEquipment(new AdventureLoot({size:"medium",floor:1,seed:42,theme:"dark-dungeon"},ItemRegistry))
    const base=u.attackSpeed
    cast()
    const effect=DivineFervor.current(u)!
    effect.update(900)
    const saved=effect.snapshot()
    FireEmpowerment.apply(u,add("melisandre"),3000,.5,.2)
    gear.sync(u,[{key:"rod",id:"rod"}])
    gear.sync(u,[])
    gear.rebuild(u)
    expect(effect.snapshot()).toEqual(saved)
    expect(u.attackSpeed).toBeCloseTo(base*2.1)
    u.expireStatusEffects()
    expect(u.attackSpeed).toBeCloseTo(base)
})

it.each(["manual","auto","npc"])("attacks an isolated summoned guard without a projectile: %s",mode=>{
    const {u,enemy,scene,overlaps,playAnimation}=battle()
    u.setPosition(100,100)
    enemy.setPosition(132,100)
    enemy.team=scene.enemyTeam.minions
    vi.spyOn(scene.enemyTeam,"getChildren").mockReturnValue([])
    vi.spyOn(scene.enemyTeam.minions,"getChildren").mockReturnValue([enemy])
    u.target=undefined
    const e=new AdventureEncounter("a","p")
    const human=new AdventureController(u,e,[])
    u.control=human
    expect(human.canCast()).toBe(false)
    if(mode==="npc"){
        const map=new DungeonLayout(12,12,1)
        map.carve(1,1,10,10)
        const ai=new AdventureCompanion(u,e,new DungeonNavigation(new DungeonGeometry(map)),0)
        Object.assign(scene,{combatProximity:{queryCircle:()=>[u,enemy],queryAvoidanceNeighbors:()=>[]}})
        u.control=ai
        ai.leader=u
        ai.decide()
    }else{
        e.submit({encounterId:"a",playerId:"p",sequence:1,aimX:mode==="manual"?1:0,aimY:0,
            aimSource:mode==="manual"?"touch":undefined,moveX:0,moveY:0})
        human.prepare({x:0,y:0,width:600,height:600},"godric")
        human.decide()
    }
    expect(u.target).toBe(enemy)
    const before=enemy.health
    playAnimation(u)
    expect(enemy.health).toBeLessThan(before)
    expect(overlaps).toHaveLength(0)
})
