import { readFileSync } from "node:fs"

/** Version of the shell contract. Raise it with `REQUIRED_SHELL` (src/platform/desktop.ts) when the contract changes. */
export const SHELL_VERSION = 1

/** Origin of the game inside the app. Saves and permissions are bound to it: never change it. */
export const APP_ORIGIN = "app://grimfight"

/** `channel.json`, written by the packager from `channels.json`: how this package was distributed. */
export interface Channel {
    name: string
    /** Whether this channel downloads new content by itself. Off: only the packaged content runs. */
    updates: boolean
    /** Public game address: content updates, signaling and invite links. */
    site: string
}

export function parseChannel(data: unknown): Channel {
    const { name, updates, site } = (data ?? {}) as Partial<Channel>
    if (typeof name !== "string" || typeof updates !== "boolean" || typeof site !== "string") throw Error("Invalid channel.json")
    const url = new URL(site)
    // Plain HTTP only reaches this machine (tests): anything else could replace the game on the way.
    if (url.protocol !== "https:" && url.hostname !== "127.0.0.1") throw Error("Channel address must use HTTPS")
    return { name, updates, site: url.origin }
}

export const readChannel = (path: string) => parseChannel(JSON.parse(readFileSync(path, "utf8")))
