import { expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { execFileSync } from "node:child_process"
import { validate } from "../../scripts/item-rig/validate.ts"

it("checks every committed PNG against its source and verifies archived hashes", () => {
    execFileSync(process.execPath, ["scripts/build-item-atlases.ts", "--check"], { stdio: "pipe" })
}, 20000)

it("rejects missing, incorrectly sized and stale icons", async () => {
    const sword = readFileSync("public/assets/items/sword.png")
    await expect(validate(sword)).rejects.toThrow("missing")
    await expect(validate(sword, readFileSync("assets-src/items/legacy/sword.png"))).rejects.toThrow("invalid")
    await expect(validate(sword, readFileSync("public/assets/items/bow.png"))).rejects.toThrow("differs")
})
