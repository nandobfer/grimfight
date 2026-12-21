import type { LicenseId } from "./licenseTexts"

export interface ThirdPartyCredit {
    /** Packages covered by this notice, as published on npm. */
    packages: readonly string[]
    license: LicenseId | "MIT AND ISC"
    copyright: string
    note?: string
}

export const CREDITS_AUTHOR = "Fernando Burgos - nandoburgos.dev"
export const CREDITS_AUTHOR_URL = "https://nandoburgos.dev"

export const CREDITS_AI_NOTICE =
    "Toda a arte do jogo (personagens, monstros, retratos, arenas, ícones de itens, interface, efeitos visuais e logo) foi gerada com inteligência artificial. Parte dos textos (descrições de habilidades, itens, augments e traits) foi escrita com apoio de IA e revisada pelo autor. O jogo não gera conteúdo com IA durante a partida."

export const GAME_LICENSE = {
    name: "GNU Affero General Public License v3.0 (AGPL-3.0-only)",
    copyright: "Copyright (C) 2025-2026 Fernando Burgos",
    scope: "Vale para o código-fonte e para os assets do jogo.",
    source: "https://github.com/nandobfer/grimfight",
} as const

/**
 * Notices of the third-party code and font that ship in the production bundle. The list mirrors
 * the packages the production build actually includes (see docs/steam/ip-audit.md); packages that
 * are only declared or only used at build time are not shipped and are not listed.
 */
export const THIRD_PARTY_CREDITS: readonly ThirdPartyCredit[] = [
    { packages: ["phaser"], license: "MIT", copyright: "Copyright (c) 2024 Richard Davey, Phaser Studio Inc." },
    {
        packages: ["react", "react-dom", "react-is", "scheduler", "use-sync-external-store"],
        license: "MIT",
        copyright: "Copyright (c) Meta Platforms, Inc. and affiliates.",
    },
    { packages: ["prop-types"], license: "MIT", copyright: "Copyright (c) 2013-present, Facebook, Inc." },
    {
        packages: ["@mui/material", "@mui/icons-material", "@mui/system", "@mui/utils", "@mui/private-theming", "@mui/styled-engine"],
        license: "MIT",
        copyright: "Copyright (c) 2014 Call-Em-All",
    },
    {
        packages: [
            "@emotion/react",
            "@emotion/styled",
            "@emotion/cache",
            "@emotion/hash",
            "@emotion/is-prop-valid",
            "@emotion/memoize",
            "@emotion/serialize",
            "@emotion/sheet",
            "@emotion/unitless",
            "@emotion/use-insertion-effect-with-fallbacks",
            "@emotion/utils",
            "@emotion/weak-memoize",
        ],
        license: "MIT",
        copyright: "Copyright (c) Emotion team and other contributors",
    },
    { packages: ["stylis"], license: "MIT", copyright: "Copyright (c) 2016-present Sultan Tarimo" },
    { packages: ["@babel/runtime"], license: "MIT", copyright: "Copyright (c) 2014-present Sebastian McKenzie and other contributors" },
    { packages: ["@popperjs/core"], license: "MIT", copyright: "Copyright (c) 2019 Federico Zivolo" },
    { packages: ["clsx"], license: "MIT", copyright: "Copyright (c) Luke Edwards <luke.edwards05@gmail.com> (lukeed.com)" },
    { packages: ["dom-helpers"], license: "MIT", copyright: "Copyright (c) 2015 Jason Quense" },
    {
        packages: ["react-transition-group"],
        license: "BSD-3-Clause",
        copyright: "Copyright (c) 2018, React Community. Forked from React (https://github.com/facebook/react) Copyright 2013-present, Facebook, Inc.",
    },
    { packages: ["hoist-non-react-statics"], license: "BSD-3-Clause", copyright: "Copyright (c) 2015, Yahoo! Inc. All rights reserved." },
    { packages: ["recharts"], license: "MIT", copyright: "Copyright (c) 2015-present recharts" },
    {
        packages: ["victory-vendor"],
        license: "MIT AND ISC",
        copyright: "Copyright (c) Formidable",
        note: "Reexporta bibliotecas d3 (ISC), listadas abaixo.",
    },
    { packages: ["d3-array"], license: "ISC", copyright: "Copyright 2010-2023 Mike Bostock" },
    { packages: ["d3-color", "d3-path", "d3-shape", "d3-time"], license: "ISC", copyright: "Copyright 2010-2022 Mike Bostock" },
    { packages: ["d3-format"], license: "ISC", copyright: "Copyright 2010-2026 Mike Bostock" },
    { packages: ["d3-interpolate", "d3-scale", "d3-time-format"], license: "ISC", copyright: "Copyright 2010-2021 Mike Bostock" },
    { packages: ["internmap"], license: "ISC", copyright: "Copyright 2021 Mike Bostock" },
    { packages: ["@reduxjs/toolkit"], license: "MIT", copyright: "Copyright (c) 2018 Mark Erikson" },
    { packages: ["redux", "redux-thunk", "react-redux"], license: "MIT", copyright: "Copyright (c) 2015-present Dan Abramov" },
    { packages: ["reselect"], license: "MIT", copyright: "Copyright (c) 2015-2018 Reselect Contributors" },
    { packages: ["immer"], license: "MIT", copyright: "Copyright (c) 2017 Michel Weststrate" },
    { packages: ["es-toolkit"], license: "MIT", copyright: "Copyright (c) 2024 Viva Republica, Inc; Copyright OpenJS Foundation and other contributors" },
    { packages: ["eventemitter3"], license: "MIT", copyright: "Copyright (c) 2014 Arnout Kazemier" },
    { packages: ["decimal.js-light"], license: "MIT", copyright: "Copyright (c) 2020 Michael Mclaughlin" },
    { packages: ["tiny-invariant"], license: "MIT", copyright: "Copyright (c) 2019 Alexander Reardon" },
    {
        packages: ["pusher-js"],
        license: "MIT",
        copyright: "Copyright (c) 2020 Pusher, Ltd (https://pusher.com)",
        note: "Inclui código de @stablelib (Copyright (C) 2016 Dmitry Chestnykh, MIT).",
    },
    {
        packages: ["@fontsource/poppins"],
        license: "OFL-1.1",
        copyright: "Fonte Poppins. Copyright 2020 The Poppins Project Authors (https://github.com/itfoundry/Poppins)",
    },
]

/** Licenses whose full text the credits show: every license some notice cites. */
export function citedLicenses(credits: readonly ThirdPartyCredit[] = THIRD_PARTY_CREDITS): LicenseId[] {
    const ids = credits.flatMap((c) => (c.license === "MIT AND ISC" ? (["MIT", "ISC"] as const) : [c.license]))
    return [...new Set<LicenseId>(ids)]
}
