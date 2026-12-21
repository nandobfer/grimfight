# GRI-214 · Aventura

## Método

Comparei `0ba39b77` e a implementação na mesma máquina. A geração oficial e as definições reais de monstros e itens alimentam `DungeonTreasure.test.ts`: seeds de 0 a 2.999 por tema e tamanho no primeiro andar, 27 mil plantas por versão. Na Dark Dungeon, os pares de referência com e sem tesouro foram confirmados: 12/4, 54/9 e 14/7. O teste também passa por andares avançados e limita as tentativas do gerador para exercitar a contingência.

Para repetir, execute `GRI214_OUT=/tmp/opencode XP_CSV=/tmp/opencode/routes.csv pnpm test DungeonTreasure.test AdventureExperienceBalance AdventureEconomy.test`. A referência foi coletada antes da troca de regras, com a divisão inteira por pilha. A coluna de quatro carteiras da referência é uma simulação econômica; a sala anterior aceitava até três pessoas.

## Geração

| Tamanho | Grupos comuns (antes → agora) | Crescimento | Salas comuns vazias | População com guardas | Grupos na rota direta |
|---|---:|---:|---:|---:|---:|
| Pequena | 3,498 → 4,700 | 34,4% | 55,1% → 39,7% | 6,99 → 9,23 | 1,82 → 2,44 |
| Média | 6,998 → 9,405 | 34,4% | 55,5% → 40,2% | 14,51 → 19,55 | 3,00 → 4,00 |
| Grande | 11,508 → 15,258 | 32,6% | 55,2% → 40,6% | 24,16 → 32,11 | 4,20 → 5,55 |

Os pesos para quantidades crescentes são 30/70% (4–5), 15/30/55% (8–10) e 5/15/30/50% (13–16). A proporção de salas vazias exclui as salas especiais. A rota direta conta salas de encontro no caminho mínimo em links até o chefe. O grupo de guardas só existe nas plantas com tesouro e sempre acrescenta três criaturas.

## Saque e compras

Médias por planta em exploração completa, incluindo baús, guardas e tesouros. Excluem prêmio do chefe, passivas, vendas e saldo trazido de outro andar. [Dados por tema, tamanho e presença de tesouro](floors.csv). `guardGold` mede o ouro dos guardas. `wallet` representa o valor inteiro por pessoa. `firstVisit` considera o caminho mínimo em salas até a loja, incluindo o saque da própria sala. `canBuy` considera a exploração completa. Ambos medem a fração de plantas em que uma pessoa alcança o preço de um componente sem gastar antes, independentemente da disputa por estoque.

| Tamanho | Ouro bruto | Componentes | Completos | Poções | Ouro atual por carteira (1 / 2 / 3 / 4 pessoas) |
|---|---:|---:|---:|---:|---|
| Pequena | 43,90 → 32,07 | 1,93 → 1,43 | 0,312 → 0,265 | 0,253 → 0,163 | 32,07 / 15,52 / 10,01 / 7,18 |
| Média | 95,84 → 69,42 | 4,27 → 3,11 | 0,513 → 0,420 | 0,564 → 0,362 | 69,42 / 33,76 / 21,86 / 15,72 |
| Grande | 153,78 → 108,75 | 6,89 → 4,93 | 0,725 → 0,596 | 0,917 → 0,576 | 108,75 / 52,98 / 34,40 / 24,73 |

O quarteto raramente consegue comprar na primeira visita: 0%, 0,39% e 2,8% das plantas, respectivamente. Após explorar tudo, chega a 18,43%, 70,58% e 99,33%. A masmorra pequena é o principal risco de acesso à loja: sem tesouro, a compra no primeiro andar é excepcional. Mantive os preços e a distribuição aprovados para avaliação jogável.

`AdventureEconomy.test.ts`, 100 mil sorteios independentes por fonte, IDs `sample:0` a `sample:99999`, Dark Dungeon média, seed 42. As colunas mostram contagens, incluindo todas as peças do tesouro.

| Fonte | Pilhas | Faixa | Componentes | Completos | Poções |
|---|---:|---:|---:|---:|---:|
| Comum | 35.062 | 1–3 | 3.913 | 484 | 511 |
| Forte | 50.077 | 2–5 | 7.921 | 985 | 1.505 |
| Baú | 100.000 | 6–12 | 39.710 | 0 | 2.523 |
| Tesouro | 100.000 | 40–56 | 200.000 | 100.000 | 10.016 |

## XP e dificuldade

[Rotas da curva B](xp.csv): 30 seeds por tamanho (0–27, 42 e 182), 20 andares consecutivos na Dark Dungeon. As médias de XP por tipo de abate ponderam pela quantidade de criaturas. `firstEvolutionKills` conta abates na ordem dos grupos gerados, entre as rotas que evoluíram antes do primeiro chefe. `evolvedFraction` indica a fração dessas rotas. Na média em exploração completa, a primeira evolução veio após 10,7 abates, com 8,04 XP por comum e 15,20 por forte. O orçamento continua em 175 XP de monstros e 100 do chefe no primeiro andar. A exploração completa termina o andar 20 no nível 29 com 369 XP nas duas versões.

| Pessoas | Vida / dano sem NPCs | Vida / dano com seis integrantes |
|---:|---:|---:|
| 1 | 1,00 / 1,00 | 2,50 / 1,20 |
| 2 | 1,70 / 1,10 | 2,90 / 1,26 |
| 3 | 2,40 / 1,20 | 3,30 / 1,32 |
| 4 | 3,10 / 1,30 | 3,70 / 1,38 |

`AdventureDifficulty.test.ts` testa cada formação possível, `entryPosition` e `freeSpawn` nos três temas e a conservação das moedas. `AdventureBossCombat.test.ts` mede dano recebido após retomar o primeiro golpe dos três chefes, com crítico desativado e variação de dano controlada.

## Partidas em navegador

Chromium headless, Canvas, qualidade baixa, um navegador independente por participante na mesma máquina. Para repetir com `pnpm dev-nolog`, defina `PREVIEW_URL` com o endereço do servidor, `LOCAL_SIGNAL=1 CHROMIUM_GUEST=1 COOP=1` e execute `pnpm exec node --test --test-concurrency=1 __tests__/game-adventure/Adventure{Opening,Difficulty,Coop,FullResume,ResumeBoss}.browser.test.cjs`. `LOCAL_SIGNAL` substitui o intermediário da negociação SDP no teste. Os comandos e as atualizações da partida trafegam pelos canais WebRTC. O teste não mede latência de internet, Soketi ou TURN.

### Exploração com comandos de jogador

`AdventureOpening.browser.test.cjs`, Dark Dungeon pequena, seed 12. Os jogadores partem da entrada em direção ao primeiro grupo, usando movimento, interação com portas e mira. Tempos do relógio de combate do anfitrião. O contato é a primeira visão do alvo a menos de 300 pixels. A perda de vida é líquida até o abate.

| Humanos | Até contato | Até abate desde a entrada | Vida perdida pelo anfitrião |
|---:|---:|---:|---:|
| 1 | 3,66 s | 11,43 s | 48,7 |
| 2 | 3,60 s | 7,39 s | 50,3 |
| 3 | 3,61 s | 8,88 s | 49,1 |
| 4 | 3,76 s | 8,30 s | 61,3 |

Todos sobreviveram, com 13 XP coletivos e nenhum saque nesse encontro. A abertura do quarteto foi mais rápida que a solo e custou mais vida ao anfitrião. Na repetição com quatro jogadores, o abate aconteceu em 7,36 s, com perda de 80,8 de vida e confirmação dos 13 XP nos quatro clientes. A amostra não permite estimar taxa de vitória. O percurso completo, o consumo de poções e a duração natural dos chefes ainda precisam de avaliação jogável.

### Cenários técnicos

`AdventureDifficulty.browser.test.cjs` usa a grande, seed 14. As quatro entradas foram (5664, 4128), (5600, 4128), (5728, 4128) e (5664, 4192). O primeiro esqueleto tinha 302,25 de vida, 12,675 de AD e 42,25 de AP no quarteto. O recrutamento posterior preservou a escala desse esqueleto. Com dois NPCs, o Rei Esqueleto entrou com 6.660 de vida, 48,3 de AD e 75,9 de AP. Completamos a formação e encerramos o combate por preparação programática para testar a votação, a descida e o próximo andar. Esses tempos não representam duração de combate.

`AdventureCoop.browser.test.cjs` abriu cinco navegadores, confirmou a recusa do quinto, movimentação, reconexão em 2,71 s, derrota, reinício e fechamento da sala. `AdventureFullResume.browser.test.cjs` recuperou o tesouro aberto, compra, mortes e ferimentos em dupla. A variante `LEGACY_DENSITY=1` reproduz uma planta com três grupos comuns e atributos anteriores ao ajuste.

Na repetição do quarteto, J4 coletou duas moedas de monstro. As quatro carteiras permaneceram zeradas e as duas moedas continuaram no saldo após descer. J1 e J2 reanimaram J3 e J4 simultaneamente. O anfitrião verificou os dois canais ativos, e todos os clientes confirmaram os quatro personagens vivos.

### Desempenho

Grande, quatro jogadores e dois NPCs na entrada. Janela de 3,5 s no anfitrião. O intervalo entre eventos `poststep` inclui espera entre quadros. O tráfego representa bytes enviados pelos canais de dados somados dos três convidados. A memória é a estimativa de heap JS do Chromium; o tamanho salvo mede o JSON do andar.

| Execução | FPS | Intervalo p95 | Saída (B/s) | Heap JS | Save (bytes) | Gravação |
|---|---:|---:|---:|---:|---:|---:|
| Inicial | 14,2 | 230,6 ms | 38.508 | 116 MB | 38.849 | 2,8 ms |
| Após reanimações | 17,0 | 90,8 ms | 52.775 | 123 MB | 38.793 | 2,3 ms |
| Sem build ou Vitest concorrentes | 56,8 | 26,5 ms | 66.252 | 131 MB | 38.765 | 1,7 ms |

A medição isolada se aproximou de 60 FPS na entrada. Falta aferir a fluidez em combate com aceleração gráfica e aparelhos separados. Os três ensaios rodaram com renderização por software.

`AdventureResumeBoss.browser.test.cjs` (pequena, seed 4) retomou a preparação do golpe, a vitória e o andar seguinte. O teste compara as bases e a composição do chefe antes e depois de recarregar e verifica que o saque e as carteiras não mudam ao retomar a vitória.

## Verificação final

- `pnpm test __tests__/game-adventure --maxWorkers=4`: 534 testes aprovados.
- `pnpm test --maxWorkers=4`: 6.876 aprovados, 64 ignorados pela configuração das suítes. Na primeira execução concorrente, um recorte de `maricuri-gas-cloud` excedeu o tempo em `FirePilotVisuals`. A repetição integral passou com o timeout original.
- `pnpm exec tsc --noEmit`, `pnpm build-nolog` e `git diff --cached --check`: aprovados.
- Também passaram `AdventureEconomy`, `AdventureTouchRoute` e a variante `GUARDS=1` de `AdventureFullResume` em navegador. Na seed 12, dois guardas não deixaram saque e o forte deixou quatro moedas. A disputa pela pilha pagou duas a cada jogador uma única vez. A dupla retomou a partida com o anfitrião caído.
