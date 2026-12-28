import {it,expect,vi} from "vitest"
import {DungeonAudio} from "../../src/game/systems/Audio/DungeonAudio"
import {DungeonAudioSources} from "../../src/game/systems/Audio/DungeonAudioSources"
import {dungeonProfile} from "../../src/game/systems/Audio/DungeonAudioProfiles"
import {generate,tile,world} from "../../src/game/systems/Adventure/Dungeon/DungeonGenerator"
import type {Game} from "../../src/game/scenes/Game"
import type {Creature} from "../../src/game/creature/Creature"
import type {AudioDirector} from "../../src/game/systems/Audio/AudioDirector"

it.each(["infernal-throne","necropolis"] as const)("entrada, passo, aproximação, confronto e retorno: %s",theme=>{
    const config={size:"small",theme,seed:theme==="necropolis"?47279:76,floor:1} as const
    const map=generate(config),center=world(map.room("entrada"))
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
    expect(audio.layer.mock.calls.at(-1)?.[0]).toBe(profile.source)
    controller.close();controller.close()
    expect(audio.endUnderworld).toHaveBeenCalledOnce()
    expect(audio.play.mock.calls[0][4].valid()).toBe(false)
})
