# GRI-29 — Evidência dos critérios de aceite

Limitar divisões sucessivas de Slimes em combates prolongados.

## 1. Comparação antes x depois (mesmo ambiente)

**Ambiente.** Node 22 + Vitest 4 no servidor de desenvolvimento (AMD EPYC 9355P, 8 vCPUs), sem navegador. As classes reais de jogo (`Slime`, `Monster`, `Creature`, `EnemyTeam`, itens, mana e eventos de `kill`) rodam com o Phaser substituído por `__tests__/support/phaserRuntimeStub.ts`. O mesmo script temporário (não versionado) rodou em dois worktrees:

- **antes:** `origin/main` em `8f29b3d`;
- **depois:** a branch da GRI-29.

**Cenário.** Quadros de 1/60 s em velocidade 1x, até 300 s simulados. A luta é abortada se passar de 2000 unidades vivas. Os Slimes ganham mana pelo fluxo real (`gainMana`): regeneração por segundo, um ataque por segundo e mana ao serem atingidos. Ao encher, a habilidade é disparada pelo próprio `gainMana`. O time do jogador é um atacante que dá 4 golpes por segundo (`onAttackLand`, dano verdadeiro) no primeiro Slime alvejável, com o DPS indicado. A coluna "CPU por quadro" mede só a lógica simulada (mana, dano, divisão e timers), não a renderização.

| Cenário | Versão | Terminou | Duração | Pico de unidades | Clones criados | Kills | CPU por quadro p50 / p95 / máx. |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Comum: 3 Slimes, DPS 400 | antes | sim | 2,5 s | 6 | 3 | 6 | 0,011 / 0,348 / 4,60 ms |
| | depois | sim | 2,5 s | 6 | 3 | 6 | 0,011 / 0,260 / 2,51 ms |
| Comum: 3 Slimes, DPS 120 | antes | sim | 8,3 s | 8 | 9 | 12 | 0,015 / 0,152 / 6,88 ms |
| | depois | sim | 8,3 s | 8 | 9 | 12 | 0,013 / 0,068 / 48,90 ms |
| Prolongado: 3 Slimes, DPS 60 | antes | **não** (abortado com 2049 unidades aos 58 s) | — | 2049 | 2081 | 35 | 0,221 / **17,0** / 165 ms |
| | depois | sim | 45,0 s | 16 | 20 | 23 | 0,023 / 0,076 / 55,3 ms |
| Prolongado: 3 Slimes mini-boss (×3), DPS 300 | antes | **não** (abortado com 2168 unidades aos 76 s) | — | 2168 | 2249 | 85 | 0,125 / **8,17** / 93,7 ms |
| | depois | sim | 25,8 s | 12 | 18 | 21 | 0,015 / 0,063 / 47,4 ms |
| Prolongado: Slime boss (CR 30), DPS 1200 | antes | sim | 24,8 s | 11 | 22 | 23 | 0,017 / 0,061 / 48,9 ms |
| | depois | sim | 18,0 s | 6 | 7 | 8 | 0,006 / 0,028 / 47,1 ms |
| Prolongado: Slime boss (CR 30), DPS 2000 | antes | sim | 14,0 s | 11 | 15 | 16 | 0,009 / 0,041 / 51,0 ms |
| | depois | sim | 11,8 s | 6 | 7 | 8 | 0,005 / 0,032 / 5,54 ms |

Em todos os cenários, **depois**:

- **Kills:** o número de eventos de `kill` é igual ao de unidades criadas, ou seja, cada unidade morre uma vez.
- **Unidades mortas:** nenhuma ficou ativa com vida menor ou igual a zero.

Os picos isolados de ~50 ms aparecem nas duas versões e vêm de coleta de lixo e JIT do Node, não da divisão.

**Leitura.**

- **Encontros comuns, em que a luta acaba antes de muitos casts:** antes e depois são iguais, então a mecânica de divisão foi preservada.
- **Encontros prolongados, em que os Slimes chegam a castar várias vezes:** antes, a população dobrava a cada cast e a luta não terminava. Depois, ela termina com no máximo 16 unidades. O p95 de CPU por quadro cai de 8 a 17 ms (acima do orçamento de 6,9 ms de 144 Hz, só para a lógica) para menos de 0,1 ms.
- **Boss:** com os mesmos números de dano, o boss morre mais rápido porque gera menos metades com vida cheia. As metades agora herdam o AD e o AP escalonados do boss, então cada uma bate mais forte. O efeito líquido no jogo real depende do dano que os Slimes causam ao time, que este cenário não modela.

## 2. Escolha dos limites

Os candidatos foram simulados no mesmo ambiente, com cast forçado a cada 5 s e DPS fixo:

| Limites (gerações / teto de clones) | 3 Slimes comuns | Boss, DPS 2000 | Boss, DPS 5000 |
| --- | --- | --- | --- |
| sem limite (antes) | 9,7 s, pico de 24 | não termina (mais de 3000 unidades) | 11,8 s, pico de 13 |
| 2 / 16 | 6,5 s, pico de 10 | 19,3 s, pico de 4 | 6,8 s, pico de 4 |
| **3 / 16 (escolhido)** | **7,8 s, pico de 16** | **37,7 s, pico de 7** | **8,8 s, pico de 7** |
| 4 / 16 | 7,8 s, pico de 16 | 64,3 s, pico de 14 | 9,9 s, pico de 13 |
| 3 / 8 | 7,0 s, pico de 11 | — | — |
| 3 / 24 | 8,2 s, pico de 19 | — | — |

- **Por que 3 gerações:** a divisão só por dano de um Slime de tamanho base já fazia 2 gerações. Com 3, o cast ainda acrescenta uma geração, então a mecânica continua relevante. Com 4, a luta prolongada contra o boss fica cerca de 70% mais longa.
- **Por que teto de 16:** é pouco mais que o dobro do maior encontro comum (7 monstros). Serve de trava quando várias linhagens dividem ao mesmo tempo, e mais que isso só prolonga a luta, sem acrescentar mecânica.

## 3. Regressões automatizadas (`pnpm test`)

| Teste | O que garante |
| --- | --- |
| `game-monsters/SlimeSplitPolicy.test.ts` | Limites, fronteiras e ordem dos motivos de recusa, derivados das constantes exportadas. |
| `game-monsters/SlimeSplitFlow.test.ts` | Com o Slime real: casts e dano respeitam o limite de gerações; várias linhagens não passam do teto; a divisão por dano disputa o mesmo teto (recusada com o time cheio e aceita quando uma vaga é liberada); golpe letal que enche a mana da vítima no teto não a reativa, não cria clone e gera um único `kill`; espinhos do Bramble Vest que matam a última unidade do jogador no golpe que cruza o limiar encerram a rodada (`idle`, derrota) sem clone, splash ou avanço de geração; divisão recusada não cria nada e não altera o pai; o clone herda stats escalonados, itens e augments; a luta termina; nova rodada começa limpa. |

Para cada guarda (limite de gerações, teto, unidade inativa, estado de combate, herança, cálculo de stats do clone), removê-la de propósito deixa vermelhos os testes correspondentes.

## 4. Pendência: FPS no navegador

A meta de 144 FPS em combate e em preparação **não** foi medida em navegador nesta entrega:

- O servidor de desenvolvimento não tem tela nem GPU (`DISPLAY` vazio).
- O Chromium do Playwright em cache não abre, por falta de bibliotecas do sistema (`libnspr4.so`).
- Ainda não há presets gráficos na base. `FramePacing` só reserva o ponto de extensão para eles.

A medição precisa ser feita na prévia, numa máquina com monitor de 144 Hz:

1. Ligar o Performance Monitor no Debug Menu.
2. Montar um andar comum com Slimes e um andar de boss Slime, em velocidade 1x e com aceleração de overtime.
3. Registrar navegador, refresh do monitor, preset, pico de unidades, duração e tempo de quadro p50/p95, em preparação e em combate.
