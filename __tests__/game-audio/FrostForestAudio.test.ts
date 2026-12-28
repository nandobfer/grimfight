import {it,expect,vi} from "vitest"
import {reaction,signature,bestiary} from "../../src/game/systems/Audio/BestiaryAudio"
import {profile} from "../../src/game/systems/Audio/CombatAudioProfiles"
import {speciesSound,thematic} from "../../src/game/systems/Audio/FrostForestAudio"
import {contact,fatal} from "../../src/game/systems/Audio/CombatAudioResolver"
import {common13} from "../../src/game/systems/Audio/FrostForestAudioCatalog"
import {bossPlan} from "../../src/game/systems/Adventure/Expedition/AdventureBossPlan"

it.each([...thematic])("%s: assinatura, defesa e alvo", (name,s)=>{
    expect(signature(name)).toBe(s)
    expect(profile({name}).death).toBe(s.death)
    expect(fatal(s.death)).toBe(true)
    expect(reaction(name,true)).toBe(s.reaction)
    expect(contact("axe","metal",false,{type:"normal",absorbed:1,healthDamage:0},s.reaction)).toBe("absorb")
    const hero={x:1,y:0,active:true,health:2}
    const audioDirector={hero,emit:vi.fn()}
    const actor={name,scene:{audioDirector}}
    for(const phase of ["warn","land"] as const)
        speciesSound(actor as never,{points:[hero],origin:hero,radius:3} as never,[hero as never],phase,1)
    expect(audioDirector.emit.mock.calls.map(c=>[c[0],c[4]])).toEqual(common13(name)?[[`warn-${name}`,hero],[`land-${name}`,hero]]:[])
})
it("preserva Nevasca",()=>expect(signature("skeleton_cryomancer")).toBe(bestiary.get("skeleton_cryomancer")))
it.each([
    ["frozen-cathedral",13,"glacial-hammer","crystal-prison"],
    ["frozen-cathedral",47,"crystal-prison","winter-sentence"],
    ["forgotten-forest",8,"ice-galleries","entangle"],
    ["forgotten-forest",10,"crush","forest-wrath"],
    ["forgotten-forest",146,"creeping-roots","crush"],
] as const)("prévia %s %i",(theme,seed,a,b)=>{
    const p=bossPlan({theme,seed,floor:1,size:"small"})
    expect(p.monster).toBe(theme==="frozen-cathedral"?"glacial_guardian":"ancient_ent")
    expect(p.attacks).toEqual(expect.arrayContaining([a,b]))
})
