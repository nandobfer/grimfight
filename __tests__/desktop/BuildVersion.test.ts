import { describe, expect, it } from "vitest"
import { isNewer, parseRelease } from "../../desktop/src/release"
import { buildVersion } from "../../vite/buildVersion.mjs"
import { release } from "./release"

const commit = 1798000000
const later = (seconds: number) => (commit + seconds) * 1000

describe("build version", () => {
    it("follows the clock on the site, as an update of the previous build", () => {
        expect(isNewer(buildVersion("", later(1)), buildVersion("", later(0)))).toBe(true)
    })

    it("is the same for every build of a commit when the date is fixed", () => {
        const version = buildVersion(String(commit), later(60))
        expect(buildVersion(String(commit), later(9000))).toBe(version)
        expect(isNewer(buildVersion(String(commit + 1), later(0)), version)).toBe(true)
        // The site built from this commit, always after it, still updates the package.
        expect(isNewer(buildVersion("", later(60)), version)).toBe(true)
        expect(parseRelease(release(version, { "index.html": "page" })).version).toBe(version)
    })

    it.each(["yesterday", "-1", "1.5", "0", "1798000000000"])("refuses the date %s", (epoch) => expect(() => buildVersion(epoch)).toThrow())
})
