import { app, dialog, ipcMain, Menu, net, protocol, session, type BrowserWindow, type IpcMainEvent } from "electron"
import { appendFileSync, existsSync, mkdirSync, rmSync, statSync } from "node:fs"
import { join } from "node:path"
import { APP_ORIGIN, readChannel, type Channel } from "./channel.ts"
import { ContentStore } from "./contentStore.ts"
import { ContentUpdater } from "./contentUpdater.ts"
import { FileStorage } from "./fileStorage.ts"
import { channels, type Boot, type Command, type Failure } from "./ipc.ts"
import { contentHandler } from "./protocol.ts"
import { forwardSignal } from "./signalProxy.ts"
import { openWindow, toggleFullscreen } from "./window.ts"

/** Time a new release has to show the menu before it is undone. */
const TRIAL_MS = 45_000
const LOG_LIMIT = 1_000_000

/**
 * Data folder. The name is part of the save location (Steam Cloud will point at it): never change it.
 * Chromium's own files go to a subfolder, away from the saves.
 */
if (!app.commandLine.hasSwitch("user-data-dir")) app.setPath("userData", join(app.getPath("appData"), "grimfight"))
const data = app.getPath("userData")
mkdirSync(data, { recursive: true })
app.setPath("sessionData", join(data, "chromium"))

const log = join(data, "grimfight.log")
function report(message: string) {
    console.error(message)
    try {
        appendFileSync(log, `${new Date().toISOString()} ${message}\n`)
    } catch {
        // No disk left to write on: the console copy is all there is.
    }
}

// Packaged: beside app.asar, so Steam patches game files one by one. In development: the repository.
const resources = app.isPackaged ? process.resourcesPath : join(__dirname, "../resources")

protocol.registerSchemesAsPrivileged([{ scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true } }])

class DesktopApp {
    private readonly storage = new FileStorage(data, report)
    private readonly content: ContentStore
    private readonly updater: ContentUpdater
    private readonly window: BrowserWindow
    private trial?: ReturnType<typeof setTimeout>

    constructor(private readonly channel: Channel) {
        this.content = new ContentStore(join(resources, "game"), join(data, "content"), channel.updates, report)
        const fetch = (url: string, init: RequestInit) => net.fetch(url, init)
        this.updater = new ContentUpdater(this.content, channel.site, fetch, (status) => this.send(channels.update, status), report)

        // Only what the invite panel needs; notifications, camera and the rest are refused.
        const allowed = (permission: string) => permission === "clipboard-sanitized-write"
        session.defaultSession.setPermissionRequestHandler((_contents, permission, answer) => answer(allowed(permission)))
        session.defaultSession.setPermissionCheckHandler((_contents, permission) => allowed(permission))
        protocol.handle("app", contentHandler(this.content, (request) => forwardSignal(request, channel.site, fetch), report))
        this.listen()

        this.window = openWindow(join(data, "settings", "window.json"), join(resources, "icon.png"), report)
        for (const change of ["enter-full-screen", "leave-full-screen"] as const)
            this.window.on(change as "enter-full-screen", () => this.send(channels.fullscreen, this.window.isFullScreen()))
        this.window.webContents.on("render-process-gone", (_event, { reason }) => {
            if (reason !== "clean-exit") this.crashed(reason)
        })
        this.load()
    }

    focus() {
        if (this.window.isMinimized()) this.window.restore()
        this.window.focus()
    }

    /** Opens the chosen release, copying the saves first when it is not the one used last time. */
    private load() {
        clearTimeout(this.trial)
        const { replaced, version } = this.content
        if (replaced) {
            try {
                this.storage.backup(replaced)
            } catch (error) {
                report(`Saves could not be copied before changing versions: ${error}`)
            }
        }
        this.content.launch()
        if (this.content.onTrial) this.trial = setTimeout(() => this.undo(version), TRIAL_MS)
        this.window.loadURL(APP_ORIGIN + "/").catch((error) => {
            report(`Content ${version} did not load: ${error}`)
            this.undo(version)
        })
    }

    /** Goes back to the previous release if `version` is still the unproven one on screen. */
    private undo(version: string): boolean {
        if (this.window.isDestroyed() || !this.content.onTrial || this.content.version !== version) return false
        this.content.fail()
        this.load()
        return true
    }

    private crashed(reason: string) {
        report(`The game page stopped: ${reason}`)
        if (this.undo(this.content.version)) return
        const choice = dialog.showMessageBoxSync(this.window, {
            type: "error",
            title: "Grim Fight",
            message: "O jogo parou de funcionar.",
            detail: "Seu progresso salvo foi mantido.",
            buttons: ["Reabrir", "Sair"],
            cancelId: 1,
        })
        if (choice === 0) this.load()
        else app.quit()
    }

    private listen() {
        // The frame is already gone when the page saves while closing; no other page can load here.
        const trusted = ({ senderFrame }: IpcMainEvent) => senderFrame === null || senderFrame.url.startsWith(APP_ORIGIN + "/")
        const answer = (channel: string, action: (...data: string[]) => Boot | Failure) =>
            ipcMain.on(channel, (event, ...data) => {
                event.returnValue = trusted(event) ? action(...data) : "Origem não autorizada"
            })
        const saving = (action: () => void): Failure => {
            try {
                action()
            } catch (error) {
                report(`Save failed: ${error}`)
                return `Não foi possível gravar: ${error instanceof Error ? error.message : error}`
            }
        }
        answer(channels.boot, () => ({
            site: this.channel.site,
            entries: this.storage.entries(),
            fullscreen: this.window.isFullScreen(),
            update: this.updater.current,
        }))
        answer(channels.set, (key, value) => saving(() => this.storage.set(key, value)))
        answer(channels.remove, (key) => saving(() => this.storage.remove(key)))
        ipcMain.on(channels.command, (event, command: Command) => {
            if (!trusted(event)) return
            if (command === "ready") this.ready()
            if (command === "quit") this.window.close()
            if (command === "fullscreen") toggleFullscreen(this.window)
            if (command === "update" && this.updater.current.state === "ready") {
                this.updater.applied()
                this.content.choose()
                this.load()
            }
        })
    }

    /** The menu is on screen: the release works, and the network can be used without delaying the start. */
    private ready() {
        clearTimeout(this.trial)
        this.content.confirm()
        if (this.channel.updates) this.updater.start()
    }

    private send(channel: string, value: unknown) {
        if (this.window && !this.window.isDestroyed()) this.window.webContents.send(channel, value)
    }
}

// Two processes would overwrite each other's saves.
if (!app.requestSingleInstanceLock()) app.quit()
else {
    let game: DesktopApp | undefined
    app.on("second-instance", () => game?.focus())
    app.on("window-all-closed", () => app.quit())
    void app.whenReady().then(() => {
        Menu.setApplicationMenu(null)
        try {
            if (existsSync(log) && statSync(log).size > LOG_LIMIT) rmSync(log)
            game = new DesktopApp(readChannel(join(resources, "channel.json")))
        } catch (error) {
            // Playing without somewhere to save would lose the whole run.
            report(`Startup failed: ${error instanceof Error ? error.stack : error}`)
            dialog.showErrorBox("Grim Fight", `O jogo não pôde ser aberto. Detalhes em:\n${log}`)
            app.quit()
        }
    })
}
