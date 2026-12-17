import { expect, it } from "vitest"
import { QUADRUPED_FEET, QUADRUPED_RIG, proportionedQuadrupedRig } from "../../assets-src/creatures/rig/quadruped"
import { rootContact } from "../../scripts/creature-rig/skeleton"
import { CREATURE_RIGS } from "../../scripts/creature-rig/creatures"
import { RIG_DIRECTIONS } from "../../scripts/creature-rig/clips"
import { DRUID_CAT_POSES, DRUID_CAT_SCALE } from "../../assets-src/creatures/druid_cat/druid_cat.skin"
import { DRUID_BEAR_POSES } from "../../assets-src/creatures/druid_bear/druid_bear.skin"
import { quadrupedActionPoses } from "../../assets-src/creatures/rig/quadrupedPoses"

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
    // Every creature on the quadruped rig: Helyna's forms and Fandral (GRI-69).
    const animals = CREATURE_RIGS.filter(({ rig }) => rig.bones === QUADRUPED_RIG.bones)
    expect(animals.map(({ name }) => name)).toEqual(expect.arrayContaining(["druid_bear", "druid_cat", "fandral"]))
    for (const { rig, poses } of animals) for (const pose of Object.values(poses)) for (const direction of RIG_DIRECTIONS) {
        expect(rootContact(rig, pose, direction)).toEqual(QUADRUPED_FEET)
    }
})

it("draws the jaguar larger from the feet in every pose, and leaves the bear at its size", () => {
    expect(DRUID_CAT_SCALE).toBeGreaterThan(1)
    const rootScale = (pose: (typeof DRUID_CAT_POSES)[string]) => [pose.bones?.root?.sx ?? 1, pose.bones?.root?.sy ?? 1]
    for (const [name, pose] of Object.entries(DRUID_CAT_POSES)) expect(rootScale(pose), name).toEqual([DRUID_CAT_SCALE, DRUID_CAT_SCALE])
    for (const [name, pose] of Object.entries(DRUID_BEAR_POSES)) expect(rootScale(pose), name).toEqual([1, 1])
})

it("applies the figure scale to every pose of the quadruped library", () => {
    const style = { walk: { stride: 20, knee: 20, bob: 1, nod: 2, tail: 4, lift: 1, roll: 1 }, rear: 2, reach: 2, leap: 2, roar: 2 }
    const plain = quadrupedActionPoses(style)
    const scaled = quadrupedActionPoses({ ...style, scale: 1.3 })
    expect(Object.keys(scaled)).toEqual(Object.keys(plain))
    for (const [name, pose] of Object.entries(scaled)) {
        expect(pose.bones?.root, name).toMatchObject({ sx: 1.3, sy: 1.3 })
        expect(plain[name].bones?.root, name).toBeUndefined()
    }
})
