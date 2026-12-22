import { app, BrowserWindow, screen, shell } from "electron"
import { join } from "node:path"
import { APP_ORIGIN } from "./channel.ts"
import { DEFAULT_SIZE, MINIMUM_SIZE, pageZoom, readWindowState, writeWindowState } from "./windowState.ts"

/** The only window: no native menu, page kept inside `app://grimfight`, placement remembered in `statePath`. */
export function openWindow(statePath: string, icon: string, report: (message: string) => void): BrowserWindow {
    const state = readWindowState(
        statePath,
        screen.getAllDisplays().map((display) => display.workArea),
    )
    const window = new BrowserWindow({
        ...(state.bounds ?? DEFAULT_SIZE),
        minWidth: MINIMUM_SIZE.width,
        minHeight: MINIMUM_SIZE.height,
        useContentSize: !state.bounds,
        fullscreen: state.fullscreen,
        backgroundColor: "#0b0712",
        title: "Grim Fight",
        icon,
        show: false,
        webPreferences: {
            preload: join(__dirname, "preload.cjs"),
            sandbox: true,
            contextIsolation: true,
            nodeIntegration: false,
            devTools: !app.isPackaged,
        },
    })
    window.once("ready-to-show", () => {
        if (state.maximized && !state.fullscreen) window.maximize()
        window.show()
    })
    window.on("close", () => {
        try {
            writeWindowState(statePath, {
                fullscreen: window.isFullScreen(),
                maximized: window.isMaximized(),
                bounds: window.getNormalBounds(),
            })
        } catch (error) {
            report(`Window placement could not be saved: ${error}`)
        }
    })

    const contents = window.webContents
    const scale = () => {
        const [width, height] = window.getContentSize()
        contents.setZoomFactor(pageZoom(width, height))
    }
    window.on("resize", scale)
    contents.on("dom-ready", scale)
    contents.on("before-input-event", (event, input) => {
        if (input.type !== "keyDown" || input.isAutoRepeat) return
        if (input.key === "F11" || (input.key === "Enter" && input.alt)) toggleFullscreen(window)
        else if (input.key.toLowerCase() === "q" && input.control && !input.alt) window.close()
        else return
        event.preventDefault()
    })
    contents.setWindowOpenHandler(({ url }) => {
        // Credits links. Never a second window of the app.
        if (url.startsWith("https://")) void shell.openExternal(url)
        return { action: "deny" }
    })
    contents.on("will-navigate", (event) => {
        if (!event.url.startsWith(APP_ORIGIN + "/")) event.preventDefault()
    })
    return window
}

export const toggleFullscreen = (window: BrowserWindow) => window.setFullScreen(!window.isFullScreen())
