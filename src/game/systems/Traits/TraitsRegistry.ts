import { RNG } from "../../tools/RNG"
import { ArcanistTrait } from "./ArcanistTrait"
import { AssassinTrait } from "./AssassinTrait"
import { AttackerTrait } from "./AttackerTrait"
import { ClericTrait } from "./ClericTrait"
import { ColossusTrait } from "./ColossusTrait"
import { DeathEaterTrait } from "./DeathEaterTrait"
import { DestinyTrait } from "./DestinyTrait"
import { DruidTrait } from "./DruidTrait"
import { FeralTrait } from "./FeralTrait"
import { HolyTrait } from "./HolyTrait"
import { IncendiaryTrait } from "./IncendiaryTrait"
import { NobleTrait } from "./NobleTrait"
import { PoisonerTrait } from "./PoisonerTrait"
import { WinterTrait } from "./WinterTrait"
import { SorcererTrait } from "./SorcererTrait"
import { SpeedyTrait } from "./SpeedyTrait"
import { SniperTrait } from "./SniperTrait"
import { Trait } from "./Trait"

type Ctor = new (comp: string[]) => Trait

export class TraitsRegistry {
    private static registry: Map<string, { ctor: Ctor; comp: string[] }> = new Map()

    static register(name: string, ctor: Ctor, comp: string[] = []) {
        this.registry.set(name, { ctor, comp })
    }
    static getAllRegistered(): string[] {
        return Array.from(this.registry.keys())
    }
    static create(name: string, data?: Trait): Trait {
        const entry = this.registry.get(name)
        if (!entry) throw new Error(`Trait not found: ${name}`)
        const CustomTrait = entry.ctor
        const augment = new CustomTrait(entry.comp)

        if (data) {
            for (const [key, value] of Object.entries(data)) {
                // @ts-ignore
                augment[key] = value
            }
        }

        return augment
    }
    static names(): string[] {
        return [...this.registry.keys()]
    }
    static entries(): Array<{ name: string; entry: { ctor: Ctor; comp: string[] } }> {
        return [...this.registry.entries()].map(([name, entry]) => ({ name, entry }))
    }

    static random(exclude: string[] = []) {
        const name = RNG.pick(this.names().filter((item) => !exclude.includes(item)))
        const augment = this.create(name)
        return augment
    }

    static randomList(quantity: number) {
        return Phaser.Utils.Array.Shuffle(TraitsRegistry.names())
            .slice(0, quantity)
            .map((aug) => TraitsRegistry.create(aug))
    }

    static compTraits(comp: string[], grants?: ReadonlySet<string>) {
        const entries = this.entries()
        const matchingTraits = entries
            .filter((entry) => grants?.has(entry.name) || entry.entry.comp.some((c) => comp.includes(c)))
            .map((entry) => {
                const CustomTrait = entry.entry.ctor
                return new CustomTrait(entry.entry.comp)
            })
        return matchingTraits
    }
}

TraitsRegistry.register("Attacker", AttackerTrait, ["grok", "mordred", "vania", "laherce", "chichi", "clover", "iago", "godric"])
TraitsRegistry.register("Arcanist", ArcanistTrait, ["luna", "freud", "yue", "zairon", "dranho", "robilton", "silvia", "lucio"])
TraitsRegistry.register("Colossi", ColossusTrait, ["maximus", "grok", "frank", "ymir", "lalatina", "rokmora", "ragnaros", "silvia", "saulo", "edno"])
TraitsRegistry.register("Swift", SpeedyTrait, ["lizwan", "statikk", "vania", "frank", "chichi", "robilton", "kirido"])
TraitsRegistry.register("Assassin", AssassinTrait, ["lizwan", "mordred", "dracula", "rukia", "freud", "fandral", "sorita", "cassio"])
TraitsRegistry.register("Sorcerer", SorcererTrait, ["neryssa", "megumin", "jadis", "zairon", "silvia", "clover", "melo", "maricuri", "rodolfo"])
TraitsRegistry.register("Deatheater", DeathEaterTrait, ["zairon", "arthas", "frank", "dracula", "lucio", "bolor", "abel", "serginho"])
TraitsRegistry.register("Poisoner", PoisonerTrait, ["lizwan", "saulo", "lucio", "nala", "antonio", "maricuri", "bolor", "filomena"])
TraitsRegistry.register("Druid", DruidTrait, ["luna", "silvano", "neryssa", "helyna", "rokmora", "fandral", "bolor"])
TraitsRegistry.register("Incendiary", IncendiaryTrait, ["uriel", "banguela", "megumin", "yue", "fandral", "melisandre", "ragnaros"])
TraitsRegistry.register("Noble", NobleTrait, ["maximus", "jadis", "statikk", "dracula", "arthas"])
TraitsRegistry.register("Winter", WinterTrait, ["neryssa", "reno", "jadis", "rukia", "ymir", "arthas", "jacrost"])
TraitsRegistry.register("Holy", HolyTrait, ["uriel", "lalatina", "melo", "godric", "cassio", "abel"])
TraitsRegistry.register("Cleric", ClericTrait, ["remulo", "luna", "melo", "jacrost", "melisandre", "dranho", "saulo"])
TraitsRegistry.register("Sniper", SniperTrait, ["laherce", "nala", "reno", "freud"])
TraitsRegistry.register("Feral", FeralTrait, ["silvano", "nala", "banguela", "helyna", "grok", "antonio"])
TraitsRegistry.register("Destiny", DestinyTrait, ["remulo", "rodolfo", "sorita", "iago", "edno", "kirido", "serginho", "filomena"])
