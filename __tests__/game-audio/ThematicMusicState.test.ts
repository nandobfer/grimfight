import {it,expect,vi} from "vitest"
import {ThematicMusicState} from "../../src/game/systems/Audio/ThematicMusicState"

it("só avança após início e saída e restaura o mesmo período",()=>{
    const random=vi.spyOn(Math,"random")
    try {
        const state=new ThematicMusicState()
        state.leave()
        expect(state.preferred).toBe("sepulchre")
        state.played("sepulchre")
        state.played("sepulchre")
        const resume=new ThematicMusicState()
        resume.restore(state.snapshot())
        expect(resume.preferred).toBe("sepulchre")
        resume.leave()
        resume.leave()
        expect(resume.preferred).toBe("condemned")
        resume.played("condemned")
        resume.leave()
        expect(resume.preferred).toBe("sepulchre")
        expect(random).not.toHaveBeenCalled()
    } finally {random.mockRestore()}
})
