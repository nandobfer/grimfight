import {afterEach,expect,it,vi} from "vitest"
import {fixture} from "./musicFixture"
import {AudioMixer} from "../../src/game/systems/Audio/AudioMixer"
import {BossStrikeAudio} from "../../src/game/systems/Audio/BossStrikeAudio"
import {defaults} from "../../src/game/systems/Audio/AudioSettings"
import type {Creature} from "../../src/game/creature/Creature"
import type {Strike} from "../../src/game/systems/MonsterAttacks/StrikeGeometry"
afterEach(()=>{vi.unstubAllGlobals()})
it.each([
    ["elder_dragon","elder-breath","dragons-lair"],
    ["seraph","light-judgment","celestial-temple"],
    ["archdemon","hell-charge","infernal-throne"],
])("protege %s até o último aviso visível sem acumular redução",(name,id,theme)=>{
    const {ctx}=fixture()
    const mixer=new AudioMixer(ctx,ctx.destination,vi.fn())
    mixer.apply(defaults)
    const target=vi.mocked(mixer.musicInput.gain.setTargetAtTime)
    const level=()=>target.mock.calls.at(-1)![0]
    const full=level()
    const audioDirector={mixer,play:vi.fn(),audible:()=>true,canHear:()=>true,sees:()=>true,dungeonMetric:vi.fn()}
    const actor={active:true,visible:true,health:1,name,getEnemyTeam:()=>({getChildren:()=>[]}),
        scene:{audioDirector,combatClock:{nowMs:0,speed:1},appearance:{theme}}} as unknown as Creature
    const strike={origin:{x:0,y:0},points:[],remaining:1900,duration:1900} as unknown as Strike
    const a=new BossStrikeAudio(),b=new BossStrikeAudio()
    a.update(actor,id,strike,1)
    const lower=level()
    expect(lower).toBeLessThan(full)
    expect(audioDirector.play.mock.calls[0][0]).toBe(`${id}-warning`)
    b.update(actor,"dragon-bite",strike,2)
    expect(level()).toBe(lower)
    a.cancel()
    expect(level()).toBe(lower)
    actor.visible=false
    b.update(actor,"dragon-bite",strike,2)
    expect(level()).toBe(full)
    expect(target.mock.calls.at(-1)![2]).toBeGreaterThan(0)
    mixer.dispose()
})
