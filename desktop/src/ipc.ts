import type { ContentUpdate } from "../../src/platform/desktop.ts"

/** Messages between the preload and the main process. */
export const channels = {
    boot: "grimfight:boot",
    set: "grimfight:set",
    remove: "grimfight:remove",
    command: "grimfight:command",
    fullscreen: "grimfight:fullscreen",
    update: "grimfight:update",
} as const

export type Command = "ready" | "quit" | "fullscreen" | "update"

export type Boot = { site: string; entries: [string, string][]; fullscreen: boolean; update: ContentUpdate }

/** Answer of the synchronous storage calls: the reason when nothing was saved. */
export type Failure = string | undefined
