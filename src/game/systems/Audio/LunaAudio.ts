/** Shared recordings; guests must accept only these hero cues from Luna. */
export const lunarSounds = {
    eclipse: "shieldCast",
    blessing: "prayer",
    flight: "holyFlight",
    contact: "holyTouch",
} as const
const allowed = new Set<string>(Object.values(lunarSounds))
export function lunarCue(actor: string, key: string) {
    return actor === "luna" && allowed.has(key)
}
