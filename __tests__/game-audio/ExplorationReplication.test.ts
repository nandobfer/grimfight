import {expect,it,vi} from "vitest"
import {generate} from "../../src/game/systems/Adventure/Dungeon/DungeonGenerator"
import {DungeonGeometry} from "../../src/game/systems/Adventure/Dungeon/DungeonGeometry"
import {ExplorationAudio} from "../../src/game/systems/Audio/ExplorationAudio"

it.each(["action","world","restore"])("a primeira abertura prevalece: %s",order=>{
    const map=generate({theme:"dark-dungeon",size:"small",seed:42,floor:1})
    const geo=new DungeonGeometry(map)
    const play=vi.fn()
    const audio=new ExplorationAudio({play} as never,()=>0,vi.fn())
    let visible=true
    const door=geo.doors[0]
    door.onOpen=()=>audio.door(door,()=>visible)
    if(order==="action")door.activate()
    geo.applyDoors(geo.doors.map(d=>d===door?10:-1),vi.fn(),order!=="restore")
    door.activate()
    expect(play).toHaveBeenCalledTimes(order==="restore"?0:1)
    visible=false
    if(order!=="restore")expect(play.mock.calls[0][4].doorVisible()).toBe(false)
    const hidden=geo.doors.find(d=>d!==door)!
    audio.door(hidden,()=>false)
    audio.door(hidden,()=>true)
    expect(play).toHaveBeenCalledTimes(order==="restore"?0:1)
})
