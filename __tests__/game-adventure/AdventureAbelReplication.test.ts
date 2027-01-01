import { it, expect, vi } from "vitest"
import { arena } from "../support/abel"
import { stats } from "../../src/game/systems/Adventure/Economy/AdventureEquipment"
import type { AdventureSession } from "../../src/game/systems/Adventure/Multiplayer/AdventureSession"

it("replica a consagração de Abel e a visibilidade de Cássio no mesmo quadro", async () => {
    await import("../../src/game/scenes/Game")
    const {AdventureReplication,Participant} = await import("../../src/game/systems/Adventure/Multiplayer/AdventureReplication")
    const {AdventureEncounter} = await import("../../src/game/systems/Adventure/AdventureEncounter")
    const {AdventureProtocol} = await import("../../src/game/systems/Adventure/Multiplayer/AdventureProtocol")
    const {version} = await import("../../src/game/systems/Adventure/Multiplayer/AdventureLobby")
    const {CharacterRegistry} = await import("../../src/game/creature/CharacterRegistry")
    const peer = (host:boolean) => {
        const {scene,a,addPlayer} = arena()
        const cassio = addPlayer(CharacterRegistry.create("cassio", scene, "cassio"))
        Object.assign(scene,{children:{list:[]},camera:{id:1},perRoundFx:{getChildren:()=>[]},enemyTeam:{getChildren:()=>[]}})
        const sight = {geo:{doors:[],applyDoors:vi.fn(),nearby:()=>[]},changes:[],explored:[],sees:()=>true} as never
        const party = [new Participant(cassio,"cassio",new AdventureEncounter("run","host"),sight,"cassio"),
            new Participant(a,"abel",new AdventureEncounter("run","guest"),sight,"abel")]
        for(const u of [a,cassio]) Object.assign(u,{texture:{has:()=>true},frame:{name:"idle_down_0"},rotation:0,scale:1})
        const send = vi.fn()
        const session = {host,id:host?"host":"guest",suspended:false,send,lobby:{find:()=>({slot:1})}} as unknown as AdventureSession
        const replication = new AdventureReplication(session,scene,party,sight,vi.fn(),vi.fn(),vi.fn(),vi.fn(),vi.fn(),{sync:vi.fn()} as never)
        return {a,cassio,session,replication,send}
    }
    const host = peer(true), guest = peer(false)
    const encoder = new AdventureProtocol(), decoder = new AdventureProtocol()
    const packet = {room:"r",attempt:"run",v:version}
    const frames:number[] = []
    host.send.mockImplementation((kind,data,fast)=>{
        if(kind!=="frame") return
        encoder.encode({...packet,kind,data},fast,text=>{
            const decoded = decoder.decode(text,fast)!
            frames.push(data.actors[1].length)
            guest.session.onPacket!("host",decoded,fast)
        })
    })
    host.a.health = 1
    host.a.shield = 1200
    host.a.empowered = true
    host.cassio.setPurchaseVisible(false)
    host.session.onPacket!("host",{...packet,kind:"sync"},false)
    expect(guest.a.empowered).toBe(true)
    expect(guest.cassio.canBeTargeted).toBe(false)
    expect([guest.a.health,guest.a.shield,guest.a.abilityPower]).toEqual([1,1200,host.a.abilityPower])
    host.a.empowered = false
    host.cassio.setPurchaseVisible(true)
    host.replication.after(1000)
    expect(frames).toEqual([17,17])
    expect(guest.a.empowered).toBe(false)
    expect(guest.cassio.canBeTargeted).toBe(true)
    guest.replication.dispose()
    host.replication.dispose()
})

it("o convidado lê os atributos finais sem duplicar Martírio", () => {
    const {a} = arena(), guest = arena().a
    guest.scene.state = "idle"
    a.health = guest.health = 1
    a.empowered = true
    a.baseAbilityPower *= 2
    a.addStatValue("abilityPower",50)
    const packet = JSON.parse(JSON.stringify(a.replica()))
    expect(guest.acceptReplica(packet,true)).toBe(true)
    expect(stats(guest)).toEqual(stats(a))
    expect(guest.shieldGrant(100)).toBe(a.shieldGrant(100))
    expect(guest.empowered).toBe(true)
    expect(guest.presentingCombat).toBe(true)
    expect(guest.acceptReplica({...packet,ap:Infinity},true)).toBe(false)
    expect(guest.acceptReplica(packet,false)).toBe(true)
    expect(guest.empowered).toBe(false)
})
