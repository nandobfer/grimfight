import { vi } from "vitest"

vi.mock("phaser", async () => {
    const { createPhaserRuntimeStub } = await import("./phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    Object.assign(globalThis, { Phaser: runtime })
    return new Proxy({ __esModule: true }, {
        get: (target, key) => key === "default" ? runtime : key in target ? Reflect.get(target, key) : Reflect.get(runtime, key),
        has: () => true,
    })
})
