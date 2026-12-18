# GRI-83 — Rodolfo

![Repouso, caminhada, dois ataques e conjuração nas quatro direções](preview-rodolfo-1x.webp)

## Identidade e movimento

O SVG e o portrait legado orientaram a paleta e o kit: cabelos prateados com mechas laterais,
pele quente, túnica marinho, ouro, medalhão e cajado de madeira com esfera azul. As cinco ações
do legado usam o mesmo equipamento. No rig, `staff`, `crystal` e `grip` são permanentes; só
`water`, `light` e `fate` são transitórios. A construção usa o humanoide proporcional e o
`staffAt` dos conjuradores, com ombros estreitos, pescoço visível e expressão adulta concentrada.
Revisei [repouso a 4x](preview-rodolfo-4x.webp), [folha de contato](contact-sheet-1x.webp),
[rosto ampliado](portrait-rig-4x.webp) e [64, 48, 35, 30, 20 px e círculo](portrait-sizes.webp).
Ajustei a inclinação do cajado para afastar as runas do rosto. O WebP lossless vem de `idle_0`
frontal, quadrado de 32 px em (17,8), com contorno de 1 px e cantos transparentes.

| Ação | Quadros por direção, SVG e atlas | Leitura |
| --- | ---: | --- |
| idle | 2 | Uma pose por tick a 3 FPS, inclusive no avanço manual |
| walking | 9 | Apoio alternado, oscilação do tronco e do cajado |
| attacking1 | 8 | Preparação longa e lançamento no 5º quadro |
| attacking2 | 6 | Gesto mais curto e lançamento no 4º quadro |
| casting | 7 | Disco dourado e estrelas no cristal; 14 FPS, uma vez |

O cajado tem escala local 1, cristal 22 px acima da mão e base 9 px abaixo. A projeção do braço
na caminhada frontal encurta o eixo até 0,883×. O cristal usa a matriz da haste; o outro braço
lança a água. `plantFeet` contrarrotaciona cada pé pela soma das rotações de coxa e canela no
perfil. Em repouso e nos golpes os dois pés ficam apoiados. A caminhada alterna o apoio pelo
`walkPose`. Nos [limites medidos](rodolfo-check-cost.json) com alfa ≥ 128 (sem sombra), os golpes
alcançam x=4 à esquerda e x=59 à direita, a conjuração chega a y=5. Sem margem extra. Mantidos
quadro 64×64, pés (32,56), origem (0,5; 0,75), offset zero e corpo Arcade 64×64.

## Verificação

- [2x](preview-rodolfo-2x.webp), [avanço manual](preview-rodolfo-stepped.webp),
  [impactos](preview-rodolfo-impact.webp), [conjuração](preview-rodolfo-casting.webp) e
  [pilotos](preview-pilotos-rodolfo.webp). A câmera procura a textura de Rodolfo, entre Robilton e Rokmora.
- [Combate misto](battle-rodolfo.webp): dois Rodolfos, Iago e Edno contra Zombie, Skeleton e Slime.
  A segunda instância reutiliza uma textura e 20 animações. Relógio de 60 Hz com vida reposta durante
  a observação. O ensaio isolado força cada faixa de destino e acompanha a animação real, sem a IA
  da rodada interrompê-la. [Fate Sorcery](battle-fate-sorcery.webp) resolve o feitiço imediatamente;
  o fim da animação não condiciona a liberação de `casting`. Water Orb, Earth Drill, Chain Lightning
  e Nuclear Fireball exibiram os sete quadros em 500 ms cada, tanto no atlas quanto no SVG.
- `RodolfoRigAtlas.test.ts` verifica o instante e alvo de Water Orb e Earth Drill, a ordem dos alvos
  de Chain Lightning, a posição de Nuclear Fireball e a recusa sem alvo. O sorteio ponderado herdado
  continua consumindo a sequência original. Mutação local: forçar `attacking1` no lugar do sorteio
  fez falhar os dois casos `weighted draw`; restaurado o fluxo herdado, ambos passaram.
- `RodolfoMigrationRemoval.test.ts` simula o catálogo sem Rodolfo antes do boot. O preload só recebe
  o SVG dele e Yue continua no atlas. `RodolfoRig.test.ts` compara contagens, slots, pivôs das mãos,
  direção da água, orçamento e pixels do portrait com a renderização da pose.
- [Atlas](reversal-atlas.webp) → [SVG](reversal-legacy.webp) → atlas pelo debug, recarregando e
  continuando a run. O [relatório](rodolfo-check.json) compara DTOs, andar, ouro, vidas, banco e loja;
  inclui o `src`, estado, tamanho e SHA-256 do avatar no histórico [novo](history-atlas.webp) e
  [anterior](history-legacy.webp). O sprite e o retrato legados continuam nos caminhos originais.

## Custo

| Métrica | SVG | Rig |
| --- | ---: | ---: |
| Página | 576×1280 | 691×273 |
| RGBA | 2.880 KiB | 736,9 KiB |
| Quadros reproduzidos | 128 | 128 (92 únicos) |
| Download | 36.485 B | 186.801 B PNG + 47.350 B JSON = 234.151 B |
| Portrait à parte | 1.742 B | 4.100 B |
| Mediana de carga, 7 amostras | 2.015 ms | 1.685 ms |

Medição pelo loader do Phaser com URLs distintas no Chromium headless / SwiftShader sob carga
compartilhada. A textura ocupa cerca de 74% menos memória RGBA, com download maior. Os tempos são
locais; a medição em desktop com GPU física do critério 7 da GRI-36 permanece pendente.

## Resultados

`pnpm atlas:creatures --check` passou nos 40 atlas e respectivos portraits. A exportação global
atualizou apenas a linha de Rodolfo no inventário. Chromium: nenhuma ocorrência em `problems`.
Vitest: 3.753 aprovados e 42 ignorados no agregado. A execução geral excluiu `RigLoadTimes`
até a geração do inventário final. Os dois testes que ainda usavam Rodolfo como exemplo sem rig
passaram após trocar o exemplo por um nome ausente do catálogo (67 casos nas duas suítes reexecutadas).
Os seis casos de `RigLoadTimes` passaram com o inventário final. `pnpm exec tsc --noEmit` retornou
os mesmos 57 diagnósticos da base, verificados por comparação da saída com os fontes de HEAD.

## Reprodução

1. `pnpm atlas:creatures --only rodolfo --sheet /tmp/opencode/rodolfo`
2. Executar `run-in-docker.sh` conforme seu cabeçalho, montando `/tmp/opencode/rodolfo/final` em `/out`.
3. `pnpm exec node docs/evidence/gri-83/measure.mjs /tmp/opencode/rodolfo /tmp/opencode/rodolfo/final`
4. Transferir medianas, data e hashes de `loadRows` para `docs/evidence/gri-36/load-times.json`.
5. `pnpm atlas:creatures`, `pnpm atlas:creatures --check` e `pnpm test`.
