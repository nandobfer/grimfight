import { vi } from "vitest"
// Only composition and modifiers are run in Node. Graphical effects run in partyBrowser.
vi.mock("../../src/game/fx/FeralThreatFx", () => ({}))
vi.mock("../../src/game/fx/DeathSkullFx", () => ({}))
vi.mock("../../src/game/fx/SoulParticles", () => ({}))
vi.mock("../../src/game/fx/HolyHeal", () => ({}))
vi.mock("../../src/game/objects/StatusEffect/Dot", () => ({}))
vi.mock("../../src/game/objects/StatusEffect/Freeze", () => ({}))
