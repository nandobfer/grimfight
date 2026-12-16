import { expect, it } from "vitest"
import { QUADRUPED_FEET, QUADRUPED_RIG, proportionedQuadrupedRig } from "../../assets-src/creatures/rig/quadruped"
import { rootContact } from "../../scripts/creature-rig/skeleton"
import { CREATURE_RIGS } from "../../scripts/creature-rig/creatures"
import { RIG_DIRECTIONS } from "../../scripts/creature-rig/clips"

it("defines every quadruped joint after its parent in all three views", () => {
    const variant = proportionedQuadrupedRig("variant", { length: 2, height: 1, neck: 2, width: 1 })
    for (const rig of [QUADRUPED_RIG, variant]) {
        const visited = new Set<string>()
        for (const { name, parent } of rig.bones) {
            if (parent) expect(visited.has(parent)).toBe(true)
            for (const joints of Object.values(rig.joints)) expect(joints[name]).toBeDefined()
            visited.add(name)
        }
        for (const joints of Object.values(rig.joints)) expect(joints.root).toEqual(QUADRUPED_FEET)
    }
    expect(variant.joints.side.head).not.toEqual(QUADRUPED_RIG.joints.side.head)
})

it("keeps the same pivot in every animal pose", () => {
    const forms = CREATURE_RIGS.filter(({ formOf }) => formOf === "helyna")
    expect(forms.map(({ name }) => name)).toEqual(["druid_bear", "druid_cat"])
    for (const { rig, poses } of forms) for (const pose of Object.values(poses)) for (const direction of RIG_DIRECTIONS) {
        expect(rootContact(rig, pose, direction)).toEqual(QUADRUPED_FEET)
    }
})
