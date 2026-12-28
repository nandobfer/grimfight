import { gameStorage } from "../../../platform/gameStorage"

export const defaults = { master: 100, music: 60, combat: 80, ambient: 70, interface: 70, muted: false, muteBlur: true }
export type Settings = typeof defaults
const key = "grimfight:audio-settings:v1"
export class AudioSettings {
    private value?: Settings
    private listeners = new Set<() => void>()
    read = (): Settings => {
        if (!this.value) {
            this.value = { ...defaults }
            try {
                const data = JSON.parse(gameStorage().getItem(key) ?? "{}")
                for (const [name, base] of Object.entries(defaults)) {
                    const v = data[name]
                    if (typeof base === "boolean" ? typeof v === "boolean" : Number.isFinite(v) && v >= 0 && v <= 100)
                        Object.assign(this.value, { [name]: v })
                }
            } catch {
                /* Private storage unavailable. */
            }
        }
        return this.value
    }
    subscribe = (fn: () => void) => {
        this.listeners.add(fn)
        return () => {
            this.listeners.delete(fn)
        }
    }
    update(change: Partial<Settings>, commit = true) {
        this.value = { ...this.read(), ...change }
        this.listeners.forEach((fn) => fn())
        if (commit) this.save()
    }
    save = () => {
        try {
            gameStorage().setItem(key, JSON.stringify(this.read()))
        } catch {
            /* Keep session preference. */
        }
        this.onCommit?.()
    }
    onCommit?: () => void
}
export const audioSettings = new AudioSettings()
