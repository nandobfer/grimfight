import { it, expect, vi } from "vitest"
import { lobbyAudioState, lobbyTransition } from "../../src/game/systems/Adventure/Lobby/LobbyAudio"
import { AdventureSession } from "../../src/game/systems/Adventure/Multiplayer/AdventureSession"
import { AdventureRoster } from "../../src/game/systems/Adventure/Expedition/AdventurePersistence"

function fixture() {
    const s = new AdventureSession(vi.fn())
    let prior = lobbyAudioState(s)
    const next = () => {
        const current = lobbyAudioState(s)
        const cue = lobbyTransition(prior,current)
        prior = current
        return cue
    }
    return {s,next}
}

it("ouve decisões confirmadas sem repetir prontidão ou confundir reserva com saída", () => {
    const {s,next} = fixture()
    s.choose("megumin")
    expect(next()).toBe("uiHero")
    s.lobby.add("p")
    expect(next()).toBe("uiJoin")
    s.lobby.choose("p","vania")
    expect(next()).toBe("uiHero")
    const ready = (value:boolean) => s.lobby.ready("p",s.lobby.revision,value)
    ready(true)
    expect(next()).toBe("uiReady")
    ready(true)
    expect(next()).toBeUndefined()
    ready(false)
    expect(next()).toBe("uiCancel")
    ready(true)
    next()
    s.configure("small","")
    expect(next()).toBe("uiSelect")
    s.lobby.find("p")!.online = false
    expect(next()).toBe("uiNotice")
    s["remove"]("p",true)
    expect(next()).toBe("uiLeave")
    s.close()
})

it("aguarda readLobby, admite uma vez e reconecta sem tocar o histórico", () => {
    const {s,next} = fixture()
    s.id = "a".repeat(24)
    s.busy = true
    expect(next()).toBeUndefined()
    const host = fixture().s
    host.lobby.add(s.id)
    host.lobby.choose("host","maximus")
    const packet = {kind:"lobby",attempt:"",data:structuredClone(host.lobby),room:"",v:""}
    const receive = () => s["receive"]("host", packet, false)
    receive()
    expect(next()).toBe("uiJoin")
    receive()
    expect(next()).toBeUndefined()
    s.deadline = Date.now()+2000
    expect(next()).toBe("uiNotice")
    receive()
    expect(next()).toBeUndefined()
    s.close()
    host.close()
})

it("não autoriza por ticket vencido nem admite em convite inválido", () => {
    const {s} = fixture()
    s.changed = vi.fn()
    s.connect("!")
    expect(s.changed).toHaveBeenCalledExactlyOnceWith("uiReject")
    s.decide(42,true)
    expect(s.changed).toHaveBeenCalledTimes(1)
    s.close()
})

it.each([true,false])("sinaliza solicitação e uma única decisão válida (aceite: %s)", approve => {
    const roster = new AdventureRoster()
    roster.seat("maximus")
    roster.seat("vania")
    roster.seat("laherce")
    const save = roster.snapshot({floor:2,seed:50,size:"medium",theme:"dark-dungeon"},[])
    const s = new AdventureSession(vi.fn(),()=>structuredClone(save))
    vi.spyOn(s,"connect").mockImplementation(()=>{})
    s.resume(save,false)
    s.lobby.add("p")
    const before = lobbyAudioState(s)
    const choose = (hero: string) => s["receive"]("p",{kind:"choose",attempt:"",room:"",v:"",data:[hero,""]},false)
    const invites: string[] = []
    let state = before
    s.changed = () => {
        const next = lobbyAudioState(s)
        const cue = lobbyTransition(state, next)
        if (cue) invites.push(cue)
        state = next
    }
    choose("vania")
    const pending = lobbyAudioState(s)
    expect(lobbyTransition(before,pending)).toBe("uiInvite")
    expect(lobbyTransition(pending,pending)).toBeUndefined()
    choose("vania")
    expect(s.decision?.ticket).toBe(pending.authorization)
    expect(invites).toEqual(["uiInvite"])
    choose("laherce")
    expect(invites).toEqual(["uiInvite","uiInvite"])
    expect(s.decision?.ticket).not.toBe(pending.authorization)
    const ticket = s.decision!.ticket
    s.changed = vi.fn()
    s.decide(ticket,approve)
    s.decide(ticket,approve)
    expect(s.changed).toHaveBeenCalledExactlyOnceWith(approve ? "uiConfirm" : "uiReject")
    s.close()
})
