import {it,expect,vi} from "vitest"
import {DungeonAudio} from "../../src/game/systems/Audio/DungeonAudio"
import {DungeonAudioSources} from "../../src/game/systems/Audio/DungeonAudioSources"
import {dungeonProfile} from "../../src/game/systems/Audio/DungeonAudioProfiles"
import {generate,tile,world} from "../../src/game/systems/Adventure/Dungeon/DungeonGenerator"
import type {Game} from "../../src/game/scenes/Game"
import type {Creature} from "../../src/game/creature/Creature"
import type {AudioDirector} from "../../src/game/systems/Audio/AudioDirector"
import {spatial} from "../../src/game/systems/Audio/AudioDirector"
import {ArenaRig} from "../../src/game/systems/Arena/ArenaRig"
import {ArenaGeometry} from "../../src/game/systems/Arena/ArenaGeometry"
import {classic} from "../../src/game/systems/Arena/ArenaPresets"
import {compose} from "../../src/game/systems/Arena/ArenaComposition"

vi.mock("../../src/game/systems/Arena/ArenaRenderer",()=>({renderArena:()=>({destroy:vi.fn()})}))
vi.mock("../../src/game/systems/Arena/ArenaAtmosphere",()=>({ArenaAtmosphere:class {dispose(){}}}))

it.each(["dragons-lair"] as const)("Torre: fonte na composição e presença visível em %s",theme=>{
    const appearance={theme,seed:42},arena=new ArenaGeometry(classic)
    const plan=compose(arena,appearance)
    const points=plan.effects.filter(e=>e.frame==="treasureGleam")
        .map(e=>({x:e.x+e.w/2,y:e.y+e.h/2}))
    const enemy={x:arena.x,y:arena.y,visible:false,active:true,health:1}
    const game={appearance,combatClock:{nowMs:0},game:{},enemyTeam:{getChildren:()=>[enemy]},
        textures:{remove:vi.fn(),get:()=>({has:()=>true,get:(frame:string)=>{
            const size=frame.startsWith("chest")?148:192
            return {cutWidth:size,cutHeight:size}
        }})},get arenaRiverCenters(){return rig.riverCenters}}
    const rig=new ArenaRig(game as unknown as Game,arena)
    rig.apply(appearance)
    const audio={life:{on:vi.fn(),add:vi.fn()},layer:vi.fn(),stopPersistent:vi.fn(),play:vi.fn(),
        dungeonMetric:vi.fn(),canHear:()=>true,sees:()=>true}
    const controller=new DungeonAudio(game as unknown as Game,audio as unknown as AudioDirector)
    const profile=dungeonProfile(theme)!
    const tick=(x=arena.x)=>{
        game.combatClock.nowMs+=10000
        controller.tick(false,{x,y:arena.y})
    }
    for(const side of [-1,1]){
        const x=arena.x+side*arena.width/8
        tick(x)
        const [key,,fire]=audio.layer.mock.calls.at(-1)!
        expect(key).toBe(profile.source)
        expect(fire).toBeUndefined()
        tick(x)
        const point=audio.play.mock.calls.find(c=>c[0]==="vaultHoard")?.[1]
        expect(points).toContainEqual(point)
        expect(Math.abs(spatial(point,{x,y:arena.y},arena.width/2,false).pan)).toBeLessThanOrEqual(1)
    }
    tick();tick()
    expect(audio.play.mock.calls.map(c=>c[0])).not.toContain(profile.presence)
    enemy.visible=true
    tick();tick();tick()
    expect(audio.play).toHaveBeenCalledWith(profile.presence,enemy,enemy,false,expect.anything())
    controller.close()
    rig.dispose()
})

it.each(["dragons-lair"] as const)("entrada, passo, aproximação, confronto e retorno: %s",theme=>{
    const config={size:"small",theme,seed:186,floor:1} as const
    const map=generate(config),center=world(map.room("chefe"))
    const sources=new DungeonAudioSources(map,tile,theme)
    const nearest=sources.nearest(center,undefined,()=>true)
    expect(nearest).toBeDefined()
    expect(sources.nearest(center,nearest,()=>false)).toBeUndefined()
    const game={appearance:config,combatClock:{nowMs:0},game:{},floor:1,enemyTeam:{getChildren:()=>[hero]}}
    const hero={...center,health:10,active:true,visible:true} as Creature
    const audio={hero,life:{on:vi.fn(),add:vi.fn()},layer:vi.fn(),stopPersistent:vi.fn(),play:vi.fn(),
        dungeonMetric:vi.fn(),canHear:()=>true,sees:()=>true,endUnderworld:vi.fn()}
    const controller=new DungeonAudio(game as unknown as Game,audio as unknown as AudioDirector,sources)
    const profile=dungeonProfile(theme)!
    const tick=(fight=false)=>{game.combatClock.nowMs+=10000;controller.tick(fight,center)}
    tick()
    expect(audio.layer.mock.calls.map(c=>c[0])).toEqual([profile.bed,profile.source])
    audio.layer.mock.calls[0][4]()
    controller.walk(hero,0,0);controller.walk(hero,300,0)
    controller.walk(hero,315,0);controller.walk(hero,330,0)
    tick(true)
    expect(audio.layer.mock.calls.at(-1)?.[0]).toBe(profile.battle)
    tick();tick();tick()
    expect(audio.play.mock.calls.map(c=>c[0])).toEqual(expect.arrayContaining([profile.step,profile.presence,...profile.details]))
    expect(audio.play.mock.calls.some(([key])=>key==="gold" || key==="chest")).toBe(false)
    expect(audio.layer.mock.calls.at(-1)?.[0]).toBe(profile.source)
    controller.close();controller.close()
    expect(audio.endUnderworld).toHaveBeenCalledOnce()
    expect(audio.play.mock.calls[0][4].valid()).toBe(false)
})
