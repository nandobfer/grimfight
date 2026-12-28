import {afterEach,it,expect,vi} from "vitest"
import {iceArena} from "./iceArena"
import {EventBus} from "../../src/game/tools/EventBus"
import {faces,prizes} from "../../src/game/systems/Audio/ArcaneAudioCatalog"
import {RODOLFO_OUTCOMES,RODOLFO_OUTCOME_BANDS} from "../../src/game/creature/classes/RodolfoDestiny"
import {SORITA_DROP_ROLLS} from "../../src/game/creature/classes/SoritaDice"
import {AdventureEconomy} from "../../src/game/systems/Adventure/Economy/AdventureEconomy"
import type {Receipt} from "../../src/game/systems/Adventure/Economy/AdventureEconomy"
import {presentDestiny} from "../../src/game/systems/Adventure/Multiplayer/AdventureEconomyReplication"
import {DungeonObject} from "../../src/game/systems/Adventure/Dungeon/DungeonEconomyVisuals"
import {AdventureLoot} from "../../src/game/systems/Adventure/Economy/AdventureLoot"
import {ItemRegistry} from "../../src/game/systems/Items/ItemRegistry"

afterEach(()=>{EventBus.emit("gamestate","idle");vi.restoreAllMocks()})
it("na Torre a bolsa recebe o prêmio antes da confirmação",()=>{
    const a=iceArena(),u=a.hero("sorita")
    const bag=vi.spyOn(a.scene,"addItemToBag").mockImplementation(()=>{})
    vi.spyOn(a.scene,"saveProgress").mockImplementation(()=>{})
    vi.spyOn(ItemRegistry,"randomArtifact").mockReturnValue({} as ReturnType<typeof ItemRegistry.randomArtifact>)
    const roll=vi.spyOn(u,"rollDestiny").mockReturnValue(1)
    a.scene.enemyTeam.emit("died",a.enemy)
    expect(a.cues()).toEqual([])
    roll.mockReturnValue(SORITA_DROP_ROLLS.artifact[0])
    a.scene.enemyTeam.emit("died",a.enemy)
    expect(a.cues()).toEqual(["lootRelic"])
    expect(a.emit.mock.invocationCallOrder[0]).toBeGreaterThan(bag.mock.invocationCallOrder[0])
})
it.each(faces)("Sorita confirma %s após a única decisão e preserva o dano",key=>{
    const a=iceArena(),u=a.hero("sorita")
    const roll=vi.spyOn(u,"rollDestiny").mockReturnValue(faces.indexOf(key)+1)
    const hit=vi.spyOn(a.enemy,"takeDamage")
    u.castAbility()
    expect(roll).toHaveBeenCalledOnce()
    expect(a.cues()).toEqual([key])
    expect(a.emit.mock.invocationCallOrder[0]).toBeGreaterThan(roll.mock.invocationCallOrder[0])
    expect(hit).toHaveBeenCalledOnce()
})
it.each(RODOLFO_OUTCOMES)("Rodolfo confirma %s sem antecipar impacto",outcome=>{
    const a=iceArena(),u=a.hero("rodolfo")
    const roll=vi.spyOn(u,"rollDestiny").mockReturnValue(RODOLFO_OUTCOME_BANDS[outcome].min)
    u.castAbility()
    expect(roll).toHaveBeenCalledOnce()
    expect(a.cues()).toEqual([{water:"fateWater",drill:"fateDrill",chain:"fateChain",nuke:"fateIgnite"}[outcome]])
    expect(a.emit.mock.invocationCallOrder[0]).toBeGreaterThan(roll.mock.invocationCallOrder[0])
    if(outcome==="water" || outcome==="drill"){
        a.resolveProjectiles()
        expect(a.cues()[1]).toBe(outcome==="water"?"fateSplash":"fateStone")
    }
})
it("só concede uma categoria por origem, inclusive na fila e após restauração",()=>{
    const loot=new AdventureLoot({theme:"dark-dungeon",size:"small",floor:1,seed:42},{
        components:()=>["sword"],completed:()=>["deathblade"],artifacts:()=>["dawncore"],combinationResultFor:()=>null,
    })
    const create=()=>new AdventureEconomy(loot,new Map(),["a"])
    const access={near:()=>true,position:{x:100,y:100},place:()=>undefined}
    const a=create()
    expect(a.destiny("none",()=>1,access)?.tier).toBeUndefined()
    for(const [tier,rolls] of Object.entries(SORITA_DROP_ROLLS)){
        const reward=a.destiny(tier,()=>rolls[0],access)
        expect(reward?.drop).toBeUndefined()
        expect(reward?.tier).toBe(tier)
        expect(prizes[reward!.tier!]).toBeTruthy()
        const b=create()
        b.resume(JSON.parse(JSON.stringify(a.snapshot())))
        expect(b.destiny(tier,()=>{throw Error("reroll")},access)).toBeUndefined()
    }
})
it("a fila restaurada só anuncia o prêmio ao surgir na posição liberada",()=>{
    const {scene,play}=iceArena()
    const loot=new AdventureLoot({theme:"dark-dungeon",size:"small",floor:1,seed:42},{
        components:()=>["sword"],completed:()=>["deathblade"],artifacts:()=>["dawncore"],combinationResultFor:()=>null,
    })
    const create=()=>new AdventureEconomy(loot,new Map(),["a"])
    const point={x:71,y:54}, access={near:()=>true,position:{x:100,y:100},place:()=>point}
    const a=create()
    const direct=a.destiny("first",()=>10,access)!
    expect(direct.drop).toBeTruthy()
    const queued=a.destiny("second",()=>100,{...access,place:()=>undefined})!
    expect(queued.drop).toBeUndefined()
    const b=create()
    b.resume(JSON.parse(JSON.stringify(a.snapshot())))
    const old={market:b.snapshot().market,revision:0}
    const receipt:Receipt={}
    b.run("a",1,{op:"use",id:direct.drop!},access,receipt)
    const state={...receipt,market:b.snapshot().market,revision:1}
    expect(state.market.ground[0]).toMatchObject({...point,item:queued.item})
    const image={setVisible:()=>{}}
    const object:DungeonObject=Object.assign(Object.create(DungeonObject.prototype),{base:image,image,elapsed:-1})
    const objects=new Map([[state.destiny!.drop,object]])
    presentDestiny(scene,objects,{...state,full:true},old)
    object.draw(true,false,0,0)
    presentDestiny(scene,objects,state,old)
    object.draw(false,false,0,0)
    object.draw(true,false,0,0)
    presentDestiny(scene,objects,state,old)
    expect(play).not.toHaveBeenCalled()
    object.draw(true,false,0,0)
    presentDestiny(scene,objects,state,state)
    object.draw(true,false,0,0)
    b.run("a",2,{op:"use",id:state.destiny!.drop},access,{})
    presentDestiny(scene,objects,{market:b.market,revision:2},state)
    expect(play).toHaveBeenCalledOnce()
    expect(play.mock.calls[0].slice(0,2)).toEqual(["lootRelic",point])
})
