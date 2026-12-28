import {afterEach,it,expect,vi} from "vitest"
import {iceArena} from "./iceArena"
import {EventBus} from "../../src/game/tools/EventBus"
import {faces,prizes} from "../../src/game/systems/Audio/ArcaneAudioCatalog"
import {RODOLFO_OUTCOMES,RODOLFO_OUTCOME_BANDS} from "../../src/game/creature/classes/RodolfoDestiny"
import {SORITA_DROP_ROLLS} from "../../src/game/creature/classes/SoritaDice"
import {AdventureEconomy} from "../../src/game/systems/Adventure/Economy/AdventureEconomy"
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
        expect(reward?.tier).toBe(tier)
        expect(prizes[reward!.tier!]).toBeTruthy()
        const b=create()
        b.resume(JSON.parse(JSON.stringify(a.snapshot())))
        expect(b.destiny(tier,()=>{throw Error("reroll")},access)).toBeUndefined()
    }
})
