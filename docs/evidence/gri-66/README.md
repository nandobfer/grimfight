# GRI-66: Lalatina migrada para o atlas do rig 2D, com portrait novo

Branch `feat/gri-66-migrar-lalatina-para-o-atlas-do-rig-2d-c`. O processo está em `docs/creature-rig.md` e os critérios de migração em `docs/evidence/gri-36/README.md`.

Lalatina segue o padrão da GRI-57 (Arthas), que passou a ser **o** padrão para criaturas cujo legado ataca a partir de uma folha própria maior que 64x64 (`docs/creature-rig.md`, "Standard for legacy attack sheets larger than the frame"). Como a GRI-57 ainda não estava no `main`, esta branch integra a branch da GRI-57 antes das mudanças da Lalatina. **O PR desta tarefa depende da GRI-57.**

Os dados brutos vêm de duas fontes:

- `lalatina-check.json`, escrito por `lalatina-check.mjs` (`run-in-docker.sh`), adaptado do script da GRI-57;
- a linha `lalatina` de `docs/evidence/gri-36/inventory.json`, escrita por `pnpm atlas:creatures`.

| Criatura | Substitui | O que testa |
| --- | --- | --- |
| Lalatina | `characters/lalatina.png` (LPC, 832x3456) + `characters/lalatina_attacking.png` (192x192, quadro 1, 5 de 6, impacto no 4) | Segunda personagem LPC com folha de ataque grande; tanque corpo a corpo com escudo; Avenging Shield e auras por posição |

## Solução do golpe (folha de ataque maior que 64x64)

- **Atlas:** o quadro lógico continua 64x64 (origem 0.5/0.75, pivô dos pés, quadro inicial e corpo Arcade iguais). Os dois ataques (`attacking1` e `attacking2`) usam `drawMargins` de 64 px, uma área de desenho de 192x192 como a folha legada, e os rastros dourados saem do quadro com `spriteSourceSize` negativo.
- **Tempo:** os dois ataques caem na fração de impacto da folha legada (impacto no quadro 4 de 5, ou seja, 3/5 do ataque). No clipe de 10 ticks, isso é o quadro 7. Antes do impacto há 6 ticks de antecipação (guarda, ergue a espada, recua com o escudo à frente); depois vêm o acompanhamento e a recuperação.
- **Classe:** `Lalatina` só sobrescreve o getter `legacyAttackSheet`. A lógica que estava duplicada em `Arthas`/`Lalatina` subiu para `Character`:
  - com o visual anterior, toca `attacking` da folha e troca origem e offset do corpo durante o ataque; o ouvinte sai junto com o sprite;
  - com o atlas, alterna `attacking1`/`attacking2` por unidade, sem usar o gerador de jogo (`Phaser.Math.RND`): o legado não sorteia nada, então a troca de visual não muda loot nem outro sorteio da run. O impacto vem do atlas.
- **Carga:** a folha saiu do `Preloader`. Só o visual LPC legado a carrega (`SpritesheetCreatureVisualDefinition.character`).

## 1. Prévia (cinco ações x quatro direções, pausa, quadro a quadro)

- `/preview/creature-lalatina` mostra o LPC legado ao lado do atlas.
  - Nas linhas de ataque, o legado mostra o ataque único da folha 192x192, em escala real e com a âncora original, ao lado de cada variante do rig.
  - A célula de casting do legado mostra "sem animação", como no Zombie.
- `/preview/creature-pilotos` mostra os seis atlas: Arthas, Dranho, Iago, Lalatina, Skeleton e Zombie.

| Vista | Animações comparadas | Sprites de ataque no impacto após "Ir ao impacto" |
| --- | --- | --- |
| lalatina | 16 legado + 20 atlas (sem casting no LPC) | legado no quadro 4, atlas no quadro 7 (8/8 em cada lado) |
| pilotos | 0 + 120 | — |

Capturas:

- `preview-lalatina-1x.webp` (escala real) e `preview-lalatina-impact-2x.webp`;
- `preview-pilotos-impact.webp`;
- `preview-pilotos-{2x,4x}-scrolled.webp`: a grade dos pilotos é mais larga que o canvas e continua alcançável até a última coluna.

**Leitura artística no tamanho do jogo (1x e 2x):**

| | Lalatina |
| --- | --- |
| Identidade | Cabelo loiro longo, armadura de placas dourada/âmbar com saia de placas, capa vermelha, escudo branco em pipa com cruz vermelha e borda dourada, espada longa de aço com punho dourado. Paleta amostrada de `lalatina.png` e `lalatina_attacking.png` |
| Peso | Tanque: passo curto e plantado, pouco balanço; o escudo fica à frente na guarda e no golpe |
| Antecipação | 2 ticks de guarda + 2 erguendo a espada + 2 com o escudo à frente, antes do impacto |
| Impacto | Rastro dourado largo (corte horizontal em `attacking1`, golpe descendente em `attacking2`), que fica no acompanhamento por mais um tick |
| Pés | Nada abaixo da linha dos pés em nenhum quadro (`PilotAtlases.test.ts`) |

**Limites conhecidos da arte:**

- No perfil, o escudo fica atrás das costas (como na folha de ataque legada) e a espada fica no braço da frente.
- Na vista de frente, a espada fica na mão do lado esquerdo da tela e o escudo do lado direito, o espelho do LPC. O rig usa a mesma mão da arma em todas as vistas, como o Arthas.

## 2. Combate

Feito no jogo real, pelo fluxo normal da rodada, em passos fixos de 60 FPS. Lalatina lutou ao lado de Iago (atlas), Fandral (SVG) e de uma segunda Lalatina, contra Zombie (atlas), Skeleton (atlas) e Slime (procedural). Capturas: `battle-lalatina.webp`, `swing.webp` e `swing-glow.webp` (golpe pausado no impacto, com e sem o brilho da criatura).

- Uma segunda Lalatina não criou textura nem animação nova: continuaram 1 textura e 20 animações.
- Os dois ataques acertaram uma única vez, no quadro de impacto do atlas (7). O recorte mais largo do golpe tem 150 px, e a geometria (origem, offset e tamanho do corpo, profundidade) não mudou durante o ataque.
- Na luta mista, `attacking1` e `attacking2` completaram sem interrupção e tiveram a duração esperada para a velocidade de ataque. O corpo Arcade ficou na mesma posição relativa ao sprite em todos os passos (`0,0`), sempre 64x64.
- **Avenging Shield:** o escudo sagrado (`holy_shield`) saiu da posição da Lalatina no momento da conjuração. O efeito do voto da aura também apareceu (na captura, a aura de trás curou com `holy_beam`). Na luta, ela conjurou pelo fluxo normal de mana.

## 3. Reversão

- **Menu de debug:** "lalatina (LPC)" em "visual anterior" aplica a troca, recarrega e "Continuar" retoma a mesma run, com o mesmo time, andar, ouro, vidas, banco e loja. A folha `lalatina_attacking` só existe depois da troca (`reversal-legacy.webp`).
- **De vez:** basta remover a entrada de `RIG_ATLAS_MIGRATIONS`. `migratedCreatureVisual` volta ao LPC com a folha de ataque, sem outra edição (coberto no Vitest). `lalatina.png`, `lalatina_attacking.png` e `portraits/lalatina.webp` continuam em `public/`.

## 4. Tamanho, memória e carga

| | Página(s) | Memória RGBA | Download | Quadros tocados |
| --- | --- | ---: | ---: | ---: |
| Legado: LPC + folha de ataque | 832×3456 + 1152×768 | 14.688 KiB | 234.208 B (198.207 + 36.001) | 64 (44 do LPC + 20 da folha de ataque) |
| Rig: PNG + JSON | 848×314 | 1.040,1 KiB | 282.178 B | 152 (92 únicos) |

- **Memória:** o atlas usa cerca de 93% menos memória de textura.
- **Download:** está dentro do orçamento de ~300 KB, mas é maior que o legado (+48 KB), porque o golpe largo ocupa área que o LPC de 64x64 não tinha.
- **Carga:** no Chromium do teste (WebGL por software, Vite em desenvolvimento, URLs distintas por amostra), a mediana de cinco cargas pelo loader do jogo foi de 1.342 ms no atlas e 1.906 ms no legado, que carrega duas texturas.
- O custo de renderização em desktop com GPU física (critério 7 da GRI-36) continua em aberto.

## 5. Portrait

`portraits/lalatina-rig.webp`, exportado do mesmo rig: primeira pose de `idle`, vista de frente, recorte de 34 px em 15,10 (`portrait.crop`, porque as ombreiras e a borda do escudo pintavam os cantos de baixo do recorte padrão). Tem contorno de 1 px, fundo transparente e WebP sem perdas.

- `lalatina-portrait-sizes.png`: portrait antigo em cima e novo embaixo, a 64, 48, 35, 30 e 20 px e no avatar redondo de 48 px. O rosto (cabelo loiro, olhos verdes) fica centrado, e nada importante cai nos cantos.
- `atlas-history.webp` e `legacy-history.webp`: o avatar do histórico de recordes mostra `lalatina-rig.webp` com o atlas e `lalatina.webp` com o visual anterior.

## Verificações automatizadas

- `pnpm atlas:creatures --check`: os seis atlas e os quatro portraits conferem.
- `pnpm test`: 177 arquivos, todos verdes (1 pulado, como antes).
- Testes novos ou estendidos:
  - `LegacyAttackSheets.test.ts`: contrato de cada folha legada (arquivo e grade, fora do `Preloader`, entrada `lpcCharacterPaths` com margem só nos ataques e impacto na fração da folha);
  - `PilotsCombatFlow.test.ts`: legado × atlas para cada folha, incluindo a saída do ouvinte no `destroy`;
  - `CreatureAnimationSharing.test.ts`, `previewCompare.test.ts`, `RigOverflow.test.ts` e `CreatureVisualMigration.test.ts`: caminhos, portrait e reversão.
- Mutação: devolver `lalatina_attacking` ao `Preloader` ou tirar os `drawMargins` da Lalatina deixa `LegacyAttackSheets.test.ts` vermelho; com o código restaurado, volta ao verde.
- `pnpm exec tsc --noEmit`: nenhum diagnóstico nos arquivos alterados (os 58 existentes são anteriores).

## Reprodução

```sh
pnpm atlas:creatures --sheet /tmp/opencode/lalatina
pnpm atlas:creatures --check
pnpm test
docker run --rm --ipc=host \
  -v "$PWD":/work -v <diretório-playwright>:/pw -v <saída>:/out \
  mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-66/run-in-docker.sh
```
