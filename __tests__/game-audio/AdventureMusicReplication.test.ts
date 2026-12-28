import {it,expect,vi,afterEach} from "vitest"
import { EventEmitter } from "node:events"
const runtime=await vi.hoisted(async()=>{
    const {createPhaserRuntimeStub}=await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis,{Phaser:createPhaserRuntimeStub()}).Phaser
})
vi.mock("phaser",()=>new Proxy({__esModule:true},{
    get:(o,k)=>k==="default"?runtime:k in o?Reflect.get(o,k):Reflect.get(runtime,k),has:()=>true,
}))
import type { Game } from "../../src/game/scenes/Game"
import type { Creature } from "../../src/game/creature/Creature"
import type { AdventureSession } from "../../src/game/systems/Adventure/Multiplayer/AdventureSession"
import { AdventureCombatEvents } from "../../src/game/systems/Adventure/Multiplayer/AdventureCombatEvents"
import { AudioDirector } from "../../src/game/systems/Audio/AudioDirector"
import { AdventureMusic } from "../../src/game/systems/Audio/AdventureMusic"

afterEach(()=>AudioDirector.current?.dispose())
it("só entrega ações atuais, confirmadas e visíveis ao seletor da réplica",()=>{
    const scene={events:new EventEmitter(),game:{events:new EventEmitter()},combatClock:{nowMs:12}} as unknown as Game
    const enemy={visible:true,team:{}} as Creature, hero={visible:true,team:{}} as Creature
    const audio=scene.audioDirector=new AudioDirector(scene)
    const music=audio.adventureMusic=new AdventureMusic("dark-dungeon",hero,vi.fn())
    const action=vi.spyOn(music,"action")
    const replica=new AdventureCombatEvents(scene,{host:false} as AdventureSession,[enemy,hero],new Map(),vi.fn())
    const event={action:"action",event:"arrowHit",index:0,victim:1,occurrence:2,seq:1,world:3,point:{x:1,y:2}}
    replica.revealAudio(3,new Set([enemy]))
    replica.receive(event)
    replica.revealAudio(3,new Set([enemy,hero]))
    replica.receive({...event,seq:2,victim:9})
    replica.receive({...event,seq:3,occurrence:-1})
    replica.receive({...event,seq:4,world:1})
    expect(action).not.toHaveBeenCalled()
    replica.receive({...event,seq:5})
    replica.receive({...event,seq:5})
    replica.resetAudio(4)
    replica.revealAudio(4,new Set([enemy,hero]))
    replica.receive({...event,seq:6})
    expect(action).toHaveBeenCalledExactlyOnceWith(12,"arrowHit",enemy,hero,2)
    replica.dispose()
})
