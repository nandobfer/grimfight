import { contextBridge, ipcRenderer } from "electron"
import { DESKTOP_GLOBAL, type DesktopShell } from "../../src/platform/desktop.ts"
import { channels, type Boot, type Command, type Failure } from "./ipc.ts"

/**
 * Exposes `DesktopShell` to the page and nothing else of Electron. Reads come from a copy kept
 * here (this is the only window and the only writer); each write waits for the disk.
 */
const boot = ipcRenderer.sendSync(channels.boot) as Boot
const values = new Map(boot.entries)

function write(channel: string, ...data: string[]) {
    const failure = ipcRenderer.sendSync(channel, ...data) as Failure
    if (failure) throw Error(failure)
}

const command = (name: Command) => ipcRenderer.send(channels.command, name)

function observable<T>(channel: string, value: T) {
    const listeners = new Set<(value: T) => void>()
    ipcRenderer.on(channel, (_event, next: T) => {
        value = next
        for (const listener of listeners) listener(next)
    })
    return (listener: (value: T) => void) => {
        listeners.add(listener)
        listener(value)
        return () => {
            listeners.delete(listener)
        }
    }
}

const shell: DesktopShell = {
    site: boot.site,
    storage: {
        keys: () => [...values.keys()],
        getItem: (key) => values.get(key) ?? null,
        setItem: (key, value) => {
            write(channels.set, key, value)
            values.set(key, value)
        },
        removeItem: (key) => {
            write(channels.remove, key)
            values.delete(key)
        },
    },
    ready: () => command("ready"),
    quit: () => command("quit"),
    toggleFullscreen: () => command("fullscreen"),
    applyUpdate: () => command("update"),
    onFullscreen: observable(channels.fullscreen, boot.fullscreen),
    onUpdate: observable(channels.update, boot.update),
}

contextBridge.exposeInMainWorld(DESKTOP_GLOBAL, shell)
