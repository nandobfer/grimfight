import type { StorageLike } from "../game/tools/RunStorage"

/**
 * Contract between the game and the desktop shell (`desktop/`). The website and the PWA never have
 * a shell: `desktop()` is undefined there and every caller keeps its browser behavior.
 */

/** Global exposed by `desktop/src/preload.ts`. */
export const DESKTOP_GLOBAL = "grimfightDesktop"

/**
 * Oldest shell able to run this build. Published in `offline.json`: raise it together with
 * `SHELL_VERSION` (desktop/src/channel.ts) when the game starts needing something new from the shell.
 */
export const REQUIRED_SHELL = 1

/** Set once every save left in the app's own `localStorage` is in files. Belongs to this machine. */
export const MIGRATED_KEY = "storage-migrated"

/** Every key a move not yet finished may have copied to files. Also belongs to this machine. */
export const MOVING_KEY = "storage-moving"

/** Progress of the content update, in bytes. `shell`: the new content needs a newer executable. */
export type ContentUpdate = { state: "idle" | "loading" | "ready" | "failed" | "shell"; done?: number; total?: number }

export interface DesktopShell {
    /** Public address of the game, for links that leave this machine. */
    readonly site: string
    /** Saves kept in files. Same contract as `localStorage`: synchronous, throws when it can't write. */
    readonly storage: StorageLike
    /** The main menu is on screen: confirms the running content works. */
    ready(): void
    quit(): void
    toggleFullscreen(): void
    /** Restarts the game on the downloaded content. */
    applyUpdate(): void
    /** Both call the listener right away with the current value and return the unsubscribe. */
    onFullscreen(listener: (fullscreen: boolean) => void): () => void
    onUpdate(listener: (update: ContentUpdate) => void): () => void
}

export function desktop(): DesktopShell | undefined {
    return (globalThis as { [DESKTOP_GLOBAL]?: DesktopShell })[DESKTOP_GLOBAL]
}

/** Address friends can open: on desktop the page origin only exists inside the app. */
export function publicAddress(): string {
    const shell = desktop()
    return shell ? shell.site + "/" : location.origin + location.pathname
}
