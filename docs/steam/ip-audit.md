# Auditoria de propriedade intelectual e licenças (GRI-218 · Steam S01)

**GRI-261 · pendente por obra e gravação.** Três partituras Astra com VSCO 2 CE (CC0) e síntese própria, três matrizes de Sete Mundos V3. A licença dos instrumentos não define os direitos das faixas. Confirmar autoria, atribuição, adaptação, redistribuição e uso comercial na Steam das seis tomadas antes de incluir nos créditos e pacotes. [Procedência e revisão](../evidence/gri-261/README.md).

**Pendência GRI-260:** as cinco [gravações S25 de Sete Mundos V3](../evidence/gri-260/README.md) estão restritas à avaliação local. Falta autorização individual da matriz, adaptação em blocos, atribuição, licença, redistribuição e uso comercial na Steam, além do parecer artístico em jogo. Nenhum bloco integra o pacote, os créditos ou a licença pública.

**Pendência GRI-252:** as quatro composições da Torre e as duas candidatas de Sete Mundos V3 permanecem em escuta privada. Antes de incluir gravações, confirmar atribuição, adaptação das matrizes, redistribuição, termos comerciais para Steam e aprovação artística. [Fontes e medições](../evidence/gri-252/README.md).

Relatório preparado para a venda do Grim Fight na Steam. Ele registra a origem de cada nome de personagem, item e habilidade, a origem e a licença de tudo o que o jogo distribui e o texto da declaração de conteúdo gerado por IA.

**Decisão do dono:** nenhuma arte muda. Toda a arte do jogo foi gerada por IA e só se inspira em referências. A descaracterização é feita **apenas pelos nomes**. Visual, kit, stats e mecânica de todos os personagens e itens continuam iguais.

**Como a troca foi feita:** muda só o nome exibido ao jogador. A chave interna de cada personagem e item (registry, saves, retratos, atlas, receitas, rede da Aventura) não muda, então saves antigos carregam sem migração e já mostram os nomes novos. Histórico e recordes gravados antes da troca mantêm o nome com que foram gravados; os gravados depois usam o nome novo. Os nomes exibidos dos personagens ficam em `src/game/creature/CharacterDisplayName.ts`; os dos itens, no `metadata.name` de cada classe.

---

## 1. Personagens

Legenda de origem: **Derivado** (nome tirado de uma franquia), **Comum** (nome comum que coincide com uma franquia), **Domínio público / pessoa real**, **Original / genérico**.

Em todas as linhas a decisão de arte é a mesma: **arte mantida, só nome**.

### 1.1 Heróis (41)

| Chave interna | Nome exibido antes | Origem | Risco | Nome exibido agora |
|---|---|---|---|---|
| `megumin` | Megumin | Derivado (Konosuba) | Alto | **Megamin** |
| `lalatina` | Lalatina | Derivado (Konosuba) | Alto | **Lalatrina** |
| `banguela` | Banguela | Derivado (Como Treinar o Seu Dragão, dublagem brasileira) | Alto | **Banguelo** |
| `arthas` | Arthas | Derivado (Warcraft) | Alto | **Jarbas** |
| `ragnaros` | Ragnaros | Derivado (Warcraft) | Alto | **Magmaros** |
| `fandral` | Fandral | Derivado (Warcraft) | Alto | **Fendral** |
| `rukia` | Rukia | Derivado (Bleach) | Alto | **Rubia** |
| `chichi` | Chichi | Derivado (Dragon Ball) | Alto | **Titi** |
| `melisandre` | Melisandre | Derivado (Game of Thrones) | Alto | **Melisande** |
| `jadis` | Jadis | Derivado (As Crônicas de Nárnia) | Alto | **Jadia** |
| `statikk` | Statikk | Derivado (League of Legends) | Alto | **Statik** |
| `rokmora` | Rokmora | Derivado (Warcraft) | Médio | Rokmora (mantido por decisão do dono) |
| `reno` | Reno | Comum | Baixo | Reno (mantido) |
| `lucio` | Lucio | Comum | Baixo | Lucio (mantido) |
| `nala` | Nala | Comum | Baixo | Nala (mantido) |
| `grok` | Grok | Comum | Baixo | Grok (mantido) |
| `clover` | Clover | Comum | Baixo | Clover (mantido) |
| `yue` | Yue | Comum | Baixo | Yue (mantido) |
| `vania` | Vania | Comum | Baixo | Vania (mantido) |
| `maximus` | Maximus | Comum | Baixo | Maximus (mantido) |
| `dracula` | Dracula | Domínio público (Bram Stoker, 1897) | Nenhum | Dracula (mantido) |
| `frank` | Frank | Domínio público (Frankenstein, Mary Shelley, 1818) | Nenhum | Frank (mantido) |
| `mordred` | Mordred | Domínio público (lenda arturiana) | Nenhum | Mordred (mantido) |
| `ymir` | Ymir | Domínio público (mitologia nórdica) | Nenhum | Ymir (mantido) |
| `iago` | Iago | Domínio público (Otelo, Shakespeare) | Nenhum | Iago (mantido) |
| `freud` | Freud | Pessoa real (Sigmund Freud, nome histórico) | Nenhum | Freud (mantido) |
| `laherce` | Laherce | Original | Nenhum | Laherce |
| `lizwan` | Lizwan | Original | Nenhum | Lizwan |
| `zairon` | Zairon | Original | Nenhum | Zairon |
| `helyna` | Helyna | Original | Nenhum | Helyna |
| `melo` | Melo | Original | Nenhum | Melo |
| `jacrost` | Jacrost | Original | Nenhum | Jacrost |
| `dranho` | Dranho | Original | Nenhum | Dranho |
| `robilton` | Robilton | Original | Nenhum | Robilton |
| `silvia` | Silvia | Original | Nenhum | Silvia |
| `saulo` | Saulo | Original | Nenhum | Saulo |
| `antonio` | Antonio | Original | Nenhum | Antonio |
| `maricuri` | Maricuri | Original | Nenhum | Maricuri |
| `rodolfo` | Rodolfo | Original | Nenhum | Rodolfo |
| `sorita` | Sorita | Original | Nenhum | Sorita |
| `edno` | Edno | Original | Nenhum | Edno |

Notas:
- `megumin` é registrado pela classe `Mage` e `jadis` pela classe `Sorcerer`; nomes de classe e de arquivo não aparecem para o jogador.
- A Druida Helyna usa o mesmo corte flamejante do Fendral e não ganha nome novo. Nenhum texto visível dela citava "Fandral".
- O clone da Titi aparece no **Recount** como "Titi: …".
- Textos fixos que citavam personagens foram trocados: o aviso de prévia compartilhada do lobby da Aventura (Megumin → Megamin) e as descrições de habilidade da Lalatrina e do Magmaros.

### 1.2 Monstros (17)

Todos são **genéricos** (criaturas de fantasia sem nome próprio), risco nenhum, nome mantido.

| Chave interna | Origem |
|---|---|
| `skeleton` | Genérico |
| `slime` | Genérico |
| `zombie` | Genérico |
| `demonic` | Genérico |
| `ice_elemental` | Genérico |
| `glacial_guardian` | Genérico |
| `forest_wolf` | Genérico |
| `forest_spider` | Genérico |
| `ancient_ent` | Genérico (o termo "ent" é usado de forma genérica para árvores animadas) |
| `skeleton_king` | Genérico |
| `armored_skeleton` | Genérico |
| `skeleton_archer` | Genérico |
| `skeleton_assassin` | Genérico |
| `skeleton_necromancer` | Genérico |
| `skeleton_drainer` | Genérico |
| `skeleton_pyromancer` | Genérico |
| `skeleton_cryomancer` | Genérico |

---

## 2. Itens e habilidades

### 2.1 Itens renomeados (14)

Muda só o nome exibido. Ícone, receita, efeito e chave interna continuam iguais.

| Chave interna | Nome antes | Nome agora | Motivo |
|---|---|---|---|
| `guinsoo` | Guinsoo's Rage Blade | **Gnu's Rage Blade** | Nome próprio de LoL/TFT |
| `rabadon` | Rabadon's Death Cap | **Archmage's Death Cap** | Nome próprio de LoL/TFT |
| `warmog` | Warmog's Armor | **Warlord's Armor** | Nome próprio de LoL/TFT |
| `nashor` | Nashor's Tooth | **Wyrm's Tooth** | Nome próprio de LoL/TFT |
| `morello` | Morellonomicon | **Necronomicon** | Termo exclusivo de LoL/TFT |
| `sterak` | Sterak's Gauge | **Last Stand Gauntlet** | Nome próprio de LoL/TFT |
| `shojin` | Shojin's Spear | **Spirit Spear** | Nome próprio de LoL/TFT |
| `hextechgunblade` | Hextech Gun Blade | **Arcane Gunblade** | "Hextech" é termo exclusivo de LoL |
| `ludenstempest` | Ludens Tempest | **Echo Tempest** | Nome próprio de LoL/TFT |
| `trinityforce` | Trinity's Force | **Trinity's Might** | Nome de item de LoL |
| `redbuff` | Red Buff | **Crimson Brand** | Termo exclusivo de LoL/TFT |
| `bluebuff` | Blue Buff | **Azure Brand** | Termo exclusivo de LoL/TFT |
| `manazane` | Manazane | **Manaspire** | Nome próprio de LoL/TFT |
| `titanichydra` | Titanic Hydra | **Colossal Hydra** | Nome de item de LoL |

As fontes de dano, cura e escudo desses itens no **Recount** usam o nome do item e mudaram junto. Nenhuma descrição de outro item, augment ou trait citava os nomes antigos.

### 2.2 Itens mantidos

Formados por palavras comuns, sem nome próprio nem termo exclusivo de franquia:

- **Componentes:** Sword, Bow, Vest, Cloak, Rod, Tear, Belt, Gloves.
- **Completos:** Adaptive Helm, Archangel's Staff, Bloodthirster, Bramble Vest, Crown Guard, Death Blade, Dragon Claw, Evenshroud, Gargoyle Stoneplate, Giantslayer, Hand of Justice, Infinity Edge, Ionic Spark, Jeweled Gauntlet, Krakenslayer, Lastwhisper, Night Edge, Protector's Vow, Quicksilver Band, Spirit Visage, Steadfast Heart, Striker's Flail, Sunfire Cape, Thief's Gloves, Titan's Resolve, Void Staff.
- **Artefatos:** Dawncore, Flicker Blade, Gold Collector, Hullcrusher, Innervating Locket, Lich Bane, Prowler's Claw, Rapid Fire Cannon, Seeker's Arm Guard, Sinergizer, Talisman Of Ascension, Unending Despair, Wit's End.

### 2.3 Habilidades

| Personagem | Nome antes | Nome agora |
|---|---|---|
| Statik | Guinsoo's Rage | **Gnu's Rage** (mecânica igual) |

Mantidas por serem termos genéricos: **Ki Clone**, **Avenging Shield**, **Frost Strike**, **Renewing Mist** e **Arise**.

---

## 3. Inventário de licenças

### 3.1 Arte e assets

Todos os assets distribuídos em `public/` são gerados por scripts do próprio repositório a partir das fontes em `assets-src/`, com uma única exceção, o logo.

| Grupo | Onde fica | Como é gerado | Origem e licença |
|---|---|---|---|
| Criaturas (atlas de animação) e retratos | `public/assets/spritesheets/`, `public/assets/portraits/` | `pnpm atlas:creatures` a partir de `assets-src/creatures/` | Arte gerada por IA, de propriedade do autor |
| Arenas | `public/assets/arenas/` | `pnpm atlas:arenas` a partir de `assets-src/arenas/` | Arte gerada por IA, de propriedade do autor |
| Ícones de itens | `public/assets/items/` | `pnpm atlas:items` a partir de `assets-src/items/` | Arte gerada por IA, de propriedade do autor |
| Efeitos visuais (FX, partículas, projéteis) | `public/assets/particles/` | `pnpm atlas:fx` a partir de `assets-src/fx/` | Arte gerada por IA, de propriedade do autor |
| Interface | `public/assets/ui/` | `pnpm atlas:ui` a partir de `assets-src/ui/` | Arte gerada por IA, de propriedade do autor |
| Ícones do app (PWA, favicon) | `public/pwa/`, `public/favicon.png` | `pnpm pwa:icons` (`scripts/build-pwa-icons.ts`) | Arte gerada por IA, de propriedade do autor |
| Logo | `public/grimfight.png` | Sem script gerador | Gerado por IA, de propriedade do autor |

Todos esses assets são cobertos pela licença do repositório (seção 3.5).

### 3.2 Restos de LPC, Ragnarok Online e CraftPix

- As folhas LPC (Liberated Pixel Cup, CC-BY-SA/GPL), as folhas de Ragnarok Online e os quadros da CraftPix foram **removidos do jogo**: GRI-106 (commit `e0d72de8`, remoção das sprites antigas das criaturas e do seletor de visual) e GRI-200 (rig 2D de moedas, contadores e FX). Eles existem apenas no histórico do git e não são distribuídos.
- Nenhum pixel foi copiado dessas folhas para o rig atual.
- Os comentários das fontes do rig (`assets-src/creatures/`) que citavam o LPC como referência de tempo ou de identidade foram removidos nesta tarefa. Nenhum desenho, parâmetro ou código mudou e `pnpm atlas:creatures --check` continua passando sem alterações.
- Documentos e evidências antigas em `docs/evidence/` ainda citam o LPC: registram trabalho passado e não são distribuídos com o jogo.
- **Ação:** nenhuma.

### 3.3 Sons e músicas

Os efeitos sonoros combinam síntese própria e amostras CC0 1.0. As fontes e licenças estão no [guia do piloto](../../assets-src/audio/packages/piloto-01/guia.txt) e nos [créditos do combate universal](../../assets-src/audio/packages/combate-universal-01/guia.txt). As receitas de áudio são executadas offline. Distribuem-se os MP3 finais, sem bancos.

**S21:** Grimfight e The Gathering, geradas com Astra (IA). Partituras em `assets-src/audio/music/`, gravações em `public/assets/music/`, [CC BY 4.0](../../LICENSE-MUSIC), inclusive para distribuição comercial na Steam, com atribuição e indicação de alterações. Exceção à licença geral da seção seguinte. Síntese e VSCO 2 CE (Versilian Studios, CC0 1.0); sem distribuição do banco. [Inventário por trecho e hashes das matrizes](../../src/game/systems/Audio/MusicBlocks.json).

**S23:** No Way Back e King of the Dead usam os mesmos instrumentos, autoria por IA e termos da S21. [Manifesto técnico](../../src/game/systems/Audio/AdventureBlocks.json). Passos na Escuridão (Dndicas V3) está identificada para avaliação privada. Sua gravação permanece fora da distribuição e do crédito CC BY até autorização específica.

**S24 · bloqueada para distribuição.** O Bosque dos Eternos, Pegadas na Neve e A Marcha do Rei das Geadas (Sete Mundos V3) exigem permissões individuais de adaptação, sincronização e redistribuição comercial, com créditos confirmados. Wrath of the Ancients (Astra, composição por IA com VSCO 2 CE) aguarda decisão sobre obra, gravação e termos. A licença dos instrumentos não libera as gravações. Nenhuma das quatro integra os créditos CC BY ou o pacote Steam. [Pendências e procedência](../evidence/gri-259/README.md).

`navegacao-01`: 48 efeitos compostos offline com assistência de Astra, síntese e nove amostras CC0 de Kenney, artisticdude e Versilian Studios. [Origens e licença](../../assets-src/audio/packages/navegacao-01/guia.txt) · [Materiais por variante](../../assets-src/audio/packages/navegacao-01/conferencia.json). O jogo reproduz apenas os MP3 finais.

### 3.4 Fontes

| Fonte | Uso | Licença | Exigência |
|---|---|---|---|
| Poppins (`@fontsource/poppins` 5.3.1, pesos 400 a 900, subconjunto latino) | Interface React/MUI e textos Phaser | SIL Open Font License 1.1 | Crédito e texto da licença distribuídos junto: feito na janela de Créditos |
| Roboto (`@fontsource/roboto`) | Declarada no `package.json`, mas nunca importada | OFL-1.1 | Não vai para o bundle, não é distribuída |
| Georgia, Arial, monospace | Textos Phaser | Fontes do sistema | Não são distribuídas |

### 3.5 Licença do repositório

O `LICENSE` deixou de ser o MIT do template do Phaser (em nome da Phaser Studio) e passou a ser a **GNU Affero General Public License v3.0 (AGPL-3.0-only)** em nome de **Fernando Burgos (nandoburgos.dev)**, cobrindo **o código e a arte** (`public/`, `assets-src/`, logo e ícones). Essa decisão do dono substitui o MIT pedido na especificação.

Consequência registrada: qualquer pessoa pode redistribuir ou modificar o jogo e a arte, inclusive comercialmente, desde que publique o próprio código sob a mesma licença (e, pela AGPL, também quando oferecer o jogo modificado pela rede). Como único autor, o dono continua livre para vender o jogo na Steam sob qualquer termo. O código-fonte é indicado em `https://github.com/nandobfer/grimfight`, nos Créditos e no `package.json`.

O `package.json` também deixou de ter os dados do template (`template-react-ts`, autor Phaser Studio, links do phaserjs) e passou a declarar `name: grimfight`, autor Fernando Burgos, `license: AGPL-3.0-only` e os links do repositório.

### 3.6 Bibliotecas distribuídas no jogo

Lista conferida com `pnpm licenses list --prod` e com os módulos que o build de produção realmente inclui no bundle. Pacotes usados só no build (Babel, Vite, TypeScript etc.) não são distribuídos.

| Pacotes | Versão | Licença | Copyright |
|---|---|---|---|
| phaser | 3.90.0 | MIT | Copyright (c) 2024 Richard Davey, Phaser Studio Inc. |
| react, react-dom, react-is, scheduler, use-sync-external-store | 19.2.7 / 0.27.0 / 1.6.0 | MIT | Copyright (c) Meta Platforms, Inc. and affiliates. |
| prop-types | 15.8.1 | MIT | Copyright (c) 2013-present, Facebook, Inc. |
| @mui/material, @mui/icons-material, @mui/system, @mui/utils, @mui/private-theming, @mui/styled-engine | 7.3.x | MIT | Copyright (c) 2014 Call-Em-All |
| @emotion/* (react, styled, cache, hash, is-prop-valid, memoize, serialize, sheet, unitless, use-insertion-effect-with-fallbacks, utils, weak-memoize) | 11.14.x e afins | MIT | Copyright (c) Emotion team and other contributors |
| stylis | 4.2.0 | MIT | Copyright (c) 2016-present Sultan Tarimo |
| @babel/runtime | 7.29.7 | MIT | Copyright (c) 2014-present Sebastian McKenzie and other contributors |
| @popperjs/core | 2.11.8 | MIT | Copyright (c) 2019 Federico Zivolo |
| clsx | 2.1.1 | MIT | Copyright (c) Luke Edwards |
| dom-helpers | 5.2.1 | MIT | Copyright (c) 2015 Jason Quense |
| react-transition-group | 4.4.5 | BSD-3-Clause | Copyright (c) 2018, React Community; Copyright 2013-present, Facebook, Inc. |
| hoist-non-react-statics | 3.3.2 | BSD-3-Clause (texto próprio, com a cláusula de Yahoo! e dos contribuidores do YUI, reproduzido literalmente nos Créditos) | Copyright (c) 2015, Yahoo! Inc. |
| recharts | 3.8.1 | MIT | Copyright (c) 2015-present recharts |
| victory-vendor | 37.3.6 | MIT AND ISC | Copyright (c) Formidable (reexporta d3) |
| d3-array, d3-color, d3-format, d3-interpolate, d3-path, d3-scale, d3-shape, d3-time, d3-time-format, internmap | 3.x / 4.x / 2.x | ISC | Copyright Mike Bostock (os anos de cada pacote, como 2015-2022 no d3-path, aparecem nos Créditos como publicados) |
| @reduxjs/toolkit | 2.12.0 | MIT | Copyright (c) 2018 Mark Erikson |
| redux, redux-thunk, react-redux | 5.0.1 / 3.1.0 / 9.3.0 | MIT | Copyright (c) 2015-present Dan Abramov |
| reselect | 5.1.1 | MIT | Copyright (c) 2015-2018 Reselect Contributors |
| immer | 10.2.0 | MIT | Copyright (c) 2017 Michel Weststrate |
| es-toolkit | 1.47.0 | MIT | Copyright (c) 2024 Viva Republica, Inc |
| eventemitter3 | 5.0.4 | MIT | Copyright (c) 2014 Arnout Kazemier |
| decimal.js-light | 2.5.1 | MIT | Copyright (c) 2020 Michael Mclaughlin |
| tiny-invariant | 1.3.3 | MIT | Copyright (c) 2019 Alexander Reardon |
| pusher-js | 8.6.0 | MIT | Copyright (c) 2020 Pusher, Ltd (inclui código @stablelib, Copyright (C) 2016 Dmitry Chestnykh, MIT) |
| @fontsource/poppins | 5.3.1 | OFL-1.1 | Copyright 2020 The Poppins Project Authors |

Observações:
- MIT, ISC, BSD-3-Clause e OFL-1.1 exigem que o aviso de copyright e o texto da licença acompanhem a distribuição. O build de produção remove os comentários de licença do JavaScript (`comments: false` no terser, `vite/config.prod.mjs`), então a exigência é cumprida pela **janela de Créditos** do menu principal, que lista cada aviso acima e traz uma vez o texto completo de cada licença (`src/ui/MainMenu/Credits/`).
- O `pusher-js` distribuído é o build `dist/web/pusher.js`, que não inclui o `tweetnacl` (Unlicense): ele é dependência do pacote, mas só entra no build com criptografia (`pusher-with-encryption`), que o jogo não usa. Por isso o texto da Unlicense não aparece nos Créditos.
- Todas as licenças acima são permissivas e compatíveis com a AGPL-3.0 do jogo e com a venda comercial.

### 3.7 Mecânica

O sistema de combinação de itens (componentes que formam itens completos) e o formato auto battler seguem o modelo do Teamfight Tactics. Mecânica de jogo não é protegida por direitos autorais, por isso só os nomes foram tratados.

---

## 4. Declaração de IA para a Steam

Texto pronto para o formulário de divulgação de conteúdo gerado por IA da Steam:

> **Conteúdo pré-gerado:** toda a arte do jogo (personagens, monstros, retratos, arenas, ícones de itens, interface, efeitos visuais, ícones e logo) foi gerada com ferramentas de inteligência artificial. Parte dos textos do jogo (descrições de habilidades, itens, augments e traits) foi escrita com apoio de IA e revisada pelo autor; o restante dos textos foi escrito pelo autor.
>
> **Conteúdo gerado em tempo real:** nenhum. O jogo não gera imagens, textos nem áudio com IA durante a partida.
>
> **Áudio:** efeitos sonoros pré-renderizados por síntese e combinação de amostras CC0. Duas composições geradas com IA (Astra), orquestradas e renderizadas offline com síntese e amostras CC0.

---

## 5. Riscos residuais

- **Aventura retomada de um save antigo:** queimaduras e curas gravadas no snapshot de combate pendente guardam o nome da fonte do momento em que foram salvas (por exemplo "Red Buff"). O **Recount** pode mostrar esse nome até o efeito acabar. É um valor gravado, coerente com a regra de não reescrever o que já foi salvo.
- **Aventura entre versões diferentes:** as chaves internas são as mesmas, então a partida não quebra. A votação da expedição replica chaves e cada cliente resolve o nome exibido. O nome e a descrição da habilidade que o anfitrião replica para a ficha continuam com os nomes antigos (`formerCharacterText`), a forma que versões anteriores exibem como recebem; esta versão os mostra por `localizeCharacterText`, que troca os nomes antigos ("Megumin", "Lalatina", "Guinsoo's Rage"...) pelos novos. Assim, nas duas combinações de versão, cada jogador lê a ficha com os nomes da própria versão.
- **Histórico de itens:** registros novos gravam o nome de cada item (`itemNames`); registros antigos mostram a chave com que foram gravados.
- **Histórico:** "megumin" (registros antigos) e "Megamin" (registros novos) aparecem como entradas separadas nas estatísticas. Não há fusão retroativa.
