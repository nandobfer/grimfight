import { it, expect, vi } from "vitest"
import { arena } from "../support/abel"
import { stats } from "../../src/game/systems/Adventure/Economy/AdventureEquipment"
import type { AdventureSession } from "../../src/game/systems/Adventure/Multiplayer/AdventureSession"

it("envia um quadro completo e a atualização do mangual pelo protocolo do anfitrião", async () => {
    await import("../../src/game/scenes/Game")
    const {AdventureReplication,Participant} = await import("../../src/game/systems/Adventure/Multiplayer/AdventureReplication")
    const {AdventureEncounter} = await import("../../src/game/systems/Adventure/AdventureEncounter")
    const {AdventureProtocol} = await import("../../src/game/systems/Adventure/Multiplayer/AdventureProtocol")
    const {version} = await import("../../src/game/systems/Adventure/Multiplayer/AdventureLobby")
    const peer = (host:boolean) => {
        const {scene,a,b} = arena()
        Object.assign(scene,{children:{list:[]},camera:{id:1},perRoundFx:{getChildren:()=>[]},enemyTeam:{getChildren:()=>[]}})
        const sight = {geo:{doors:[],applyDoors:vi.fn(),nearby:()=>[]},changes:[],explored:[],sees:()=>true} as never
        const party = [new Participant(b,"bolor",new AdventureEncounter("run","host"),sight,"bolor"),
            new Participant(a,"abel",new AdventureEncounter("run","guest"),sight,"abel")]
        for(const u of [a,b]) Object.assign(u,{texture:{has:()=>true},frame:{name:"idle_down_0"},rotation:0,scale:1})
        const send = vi.fn()
        const session = {host,id:host?"host":"guest",suspended:false,send,lobby:{find:()=>({slot:1})}} as unknown as AdventureSession
        const replication = new AdventureReplication(session,scene,party,sight,vi.fn(),vi.fn(),vi.fn(),vi.fn(),vi.fn(),{sync:vi.fn()} as never)
        return {a,session,replication,send}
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
    host.session.onPacket!("host",{...packet,kind:"sync"},false)
    expect(guest.a.empowered).toBe(true)
    expect([guest.a.health,guest.a.shield,guest.a.abilityPower]).toEqual([1,1200,host.a.abilityPower])
    host.a.empowered = false
    host.replication.after(1000)
    expect(frames).toEqual([17,17])
    expect(guest.a.empowered).toBe(false)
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
