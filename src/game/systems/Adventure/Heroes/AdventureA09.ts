export const a09 = {
    jadis: "Tempestade de gelo",
    statikk: "Corrente elétrica",
    vania: "Disparo prateado",
    banguela: "Orbes flamejantes",
    reno: "Lança de gelo",
    freud: "Lâminas psíquicas",
    rokmora: "Constelações",
    yue: "Raio de fogo",
    robilton: "Gravidade",
    lucio: "Nova venenosa",
    nala: "Salva de serpentes",
    filomena: "Tear da Perdição",
    cassio: "Execução",
    maricuri: "Alquimia",
} as const
export const ranged = Object.keys(a09) as (keyof typeof a09)[]
export const heroPreview = () => ["a08", "a09", "a10"].includes(new URLSearchParams(globalThis.location?.search).get("preview") ?? "")
export const movementBlocked = (u: { frozen: boolean; moveLocked: boolean; casting: boolean; name: string }) =>
    u.frozen || u.moveLocked || (u.casting && u.name !== "yue")
