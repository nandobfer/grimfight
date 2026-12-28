import {expect,it,vi} from "vitest"
import {difference,manifestations,stages,transitions} from "../../src/game/systems/Audio/TraitAudioMap"
import {composition} from "../../src/game/systems/Adventure/Party/AdventureTraits"
import {traitKeys} from "../../src/game/systems/Audio/TraitSounds"
import {TraitsRegistry} from "../../src/game/systems/Traits/TraitsRegistry"
const runtime=await vi.hoisted(async()=>{
    const {createPhaserRuntimeStub}=await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis,{Phaser:createPhaserRuntimeStub()}).Phaser
})
vi.mock("phaser",()=>new Proxy({default:runtime},{get:(o,k)=>k in o?Reflect.get(o,k):Reflect.get(runtime,k),has:()=>true}))
it("classifica todos os traits e usa o catálogo inteiro uma vez",()=>{
    expect(Object.keys(manifestations).sort()).toEqual(TraitsRegistry.names().sort())
    expect([...transitions,...Object.values(manifestations).flat()].sort()).toEqual([...traitKeys].sort())
    for(const k of ["Arcanist","Druid","Noble","Winter","Assassin","Destiny"])expect(manifestations[k]).toEqual([])
})
it("usa os limiares do registro, sem reativar por cópia ou por mais Druids",()=>{
    const feral=TraitsRegistry.create("Feral")
    const [first,next]=[...feral.stages.keys()]
    const team=(size:number)=>stages(composition(feral.comp.slice(0,size)).filter(t=>t.name===feral.name))
    const sequence=[first-1,first,next,next-1,first-1].map(team)
    expect(sequence.slice(1).map((after,i)=>difference(sequence[i],after).key))
        .toEqual(["synergyOn","synergyUp","synergyDown","synergyOff"])
    const [one,two]=TraitsRegistry.create("Druid").comp
    const druids=(...names:string[])=>stages(composition(names).filter(t=>t.name==="Druid"))
    expect(difference(druids(one),druids(one,one,two)).count).toBe(0)
})
