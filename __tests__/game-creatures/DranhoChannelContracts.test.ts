import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"

const dranhoSource = readFileSync(join(process.cwd(), "src/game/creature/classes/Dranho.ts"), "utf8")

function methodBody(name: string): string {
    const start = dranhoSource.indexOf(`${name}(`)
    expect(start).toBeGreaterThanOrEqual(0)
    const open = dranhoSource.indexOf("{", dranhoSource.indexOf(")", start))
    let depth = 0
    for (let index = open; index < dranhoSource.length; index++) {
        if (dranhoSource[index] === "{") depth++
        if (dranhoSource[index] === "}") depth--
        if (depth === 0) return dranhoSource.slice(open, index + 1)
    }
    throw new Error(`method ${name} not closed`)
}

describe("Dranho channel source contracts", () => {
    it("cleans the channel when Dranho dies", () => {
        expect(dranhoSource).toContain("override die(): void")
        expect(methodBody("override die")).toContain("this.cleanupChannel()")
    })

    it("channels through the controller and draws only the validated target", () => {
        const body = methodBody("override withTargetUpdate")

        expect(dranhoSource).toContain("new DranhoChannelController<Creature>()")
        expect(body).toContain("this.channel.advance(")
        expect(body).toContain('step.status === "lost"')
        expect(body).toContain("this.drawChannelFx(step.target)")
        expect(body).not.toContain("this.drawChannelFx(this.target)")
        expect(body).not.toContain("this.channelTarget = this.target")
    })

    it("only releases the locks the channel itself took", () => {
        const body = methodBody("private cleanupChannel")

        expect(body).toMatch(/if \(this\.channeling\) \{\s*this\.stopChanneling\(\)/)
        expect(body).toContain("this.channel.reset()")
        expect(body).toContain("this.channelGraphic.destroy()")
    })

    it("refuses to draw the beam on an invalid target", () => {
        expect(methodBody("private drawChannelFx")).toContain("isDranhoChannelTargetValid(target)")
    })
})
