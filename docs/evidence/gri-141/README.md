# GRI-141 — Enxame Devorador

Esquerda: `c5e35c37`, revisão de `origin/main` no início da implementação. Direita: GRI-141 sobre essa base. Cada lado é um recorte de 384 × 240 pixels do canvas, sem redimensionamento. O roteiro amostra um quadro a cada quatro passos de 1/60 s. Abra as imagens no navegador para reproduzir a animação.

![Masmorra, Canvas Econômico](canvas.webp)

![Catedral Congelada, WebGL Normal e Alto](webgl.webp)

![Templo Celestial, Canvas Normal](temple.webp)

O primeiro ataque prende os ovos nas laterais dos inimigos em movimento. À direita de cada cena, o crítico garantido eleva a contagem acima da capacidade visual. No passo 85 a mana completa durante o ataque. A ruptura e o nascimento ocorrem nesse passo. O ataque termina deixando ovos novos. As formigas se sobrepõem quando perseguem o mesmo ponto; a abertura das cascas e a saída do enxame são mais fáceis de distinguir antes do contato. O percurso cruza os efeitos de Megumin. A velocidade dobra no passo 155. O esqueleto morre antes da próxima eclosão. O zumbi recebe uma segunda ninhada.

| Peça | 1× | 4× | Bytes RGBA | Pré-cargas |
|---|---|---|---:|---:|
| Ovo | [loop](antonio-egg-1.png) | [membrana](antonio-egg-4.png) | 24.552 | 1 |
| Eclosão | [ruptura](antonio-hatch-1.png) | [formiga emergindo da casca](antonio-hatch-4.png) | 89.024 | 1 |
| Formiga | [marcha](antonio-antling-1.png) | [patas e quitina](antonio-antling-4.png) | 33.376 | 1 |

O inventário do FX Rig passou de 38.482.820 para 38.629.772 bytes RGBA (+146.952). O conjunto já excedia 30 MiB antes desta alteração. `FxContracts` confere as chaves, o carregamento repetido e a compatibilidade de clipes. Nenhum arquivo removido. Antonio desenhava com Graphics. A busca por chaves e caminhos na pré-carga legada encontrou consumidores: `blood` em Creature e ParticleBurstPool, `death_particles` em SoulParticles e DeathSkullFx, `deathbolt` em Deathbolt e `explosive_pumpkin` em ExplosivePumpkinFx. Os efeitos `wind`, `wind2`, `thunder` e `purple_channeling` também têm consumidores (SoothingMist, WindProjectileFx, ThornsFx e LifeDrain).

## Revisão 1

O atlas mostra a formiga crescendo entre as metades da casca e saindo por cima. Essa silhueta se dissipa sem criar entidade de combate. A quantidade de rupturas por ninhada acompanha o perfil: até duas no Econômico, cinco no Normal e oito no Alto. A troca para o Econômico descarta as rupturas excedentes já ativas. Na captura da Masmorra, o pico caiu de 34 para 27 sprites da família, mantendo 17 formigas. A tabela de desempenho abaixo registra a implementação inicial (`e1dcc849`).

Os quatro casos de dano agora avançam `CombatClock` e `CreatureGroup.preUpdate` em velocidade dupla. Em cópia isolada, retirar `this.updateAnts(delta)` de `Antonio.update` fez os quatro falharem com zero pulsos. Restaurada a chamada, os doze testes de combate passaram.

## Reprodução

Em duas cópias com dependências instaladas via `pnpm install --frozen-lockfile`, servir a referência com `pnpm dev-nolog --host 127.0.0.1 --port 17842 --strictPort` e a implementação com o mesmo comando na porta 17841. Na raiz da implementação, em Linux com Docker:

```sh
export PW=$(mktemp -d)
pnpm --dir "$PW" add playwright@1.65.1
sh docs/evidence/gri-141/run.sh before
sh docs/evidence/gri-141/run.sh after
sh docs/evidence/gri-141/run.sh interrupt
sh docs/evidence/gri-141/run.sh performance
pnpm exec node docs/evidence/gri-141/compare.mjs
pnpm atlas:fx --sheet "$PW/sheets"
pnpm atlas:fx --check
```

`combat.mjs` inicializa o jogo e fixa a composição, as posições e os instantes de ataque. Suspende a seleção autônoma de alvos. Os inimigos têm vida ampliada, e o segundo Antonio usa crítico garantido e multiplicador aumentado para testar saturação. A mana dos Antonios cresce pela regeneração e pelos ataques em `fighting`. O caso de desempenho individual bloqueia a mana do segundo e suprime seus ataques. A medição começa após aquecimento e usa intervalos reais de `requestAnimationFrame` com passo de simulação fixo. Os arquivos temporários contêm as trajetórias integrais e capturas individuais.

`compare.mjs` exige igualdade exata de cada passo com formigas (x, y, ângulo), eventos e estado final dos dois geradores. [Canvas](canvas.json) e [WebGL](webgl.json) guardam o resumo SHA-256 das trajetórias e os eventos. Os índices de unidade seguem a ordem Antonio, Antonio crítico, Megumin, zumbi e esqueleto. Cada evento começa com o passo. `mana` registra o valor no disparo e o máximo; `birth`, a vida após cura, mana após gasto e posições iniciais; os danos registram alvo, fonte, tipo, crítico, retorno e perda de vida; `contact` identifica texto real, textura e atacante. A captura rejeita reutilização do mesmo objeto de impacto em dois pulsos.

`landAttack`, `castAbility`, `addEggs`, `consumeEggs`, `spawnAnts`, `AntonioAntling.update` e `tick` conservam a ordem de combate. `CreatureCombat.takeDamage` e `CreatureGroup.preUpdate` continuam responsáveis pela resolução do dano e pelo passo de combate. O fluxo Vitest também interrompe animações, esconde, desativa ou destrói o sprite e confere pulsos até a expiração. A morte do dono suspende as atualizações do grupo. Reviver retoma a apresentação sem uma segunda fonte de ataques.

## Verificação da implementação inicial

`pnpm test --maxWorkers=5 --testTimeout=30000`: 5.349 testes passaram e 56 foram ignorados, incluindo na execução os contratos de pré-carga e inventário. Na primeira execução completa, a exportação de `saulo-poison-gas` excedeu o timeout padrão de 5 s. O arquivo `FirePilotVisuals.test.ts` passou isoladamente com o timeout padrão e na repetição completa. Nenhuma configuração de testes foi alterada.

[Desempenho](performance.json) em Chromium headless, Canvas Econômico, 275 amostras por execução. Tempos em milissegundos. A submissão mede CPU. As capturas WebGL usaram SwiftShader; não houve medição de GPU física.

| Execução | FPS médio | P95 | P99 | Lógica | Física | Submissão | Pico de formigas / sprites da família | Listeners postupdate / tweens / luzes da cena |
|---|---:|---:|---:|---:|---:|---:|---|---|
| Um, antes | 54,83 | 17,0 | 69,9 | 0,440 | 0,104 | 0,522 | 4 / 0 | 1 / 16 / 0 |
| Um, depois | 50,46 | 55,0 | 98,8 | 0,472 | 0,108 | 0,579 | 4 / 9 | 2 / 16 / 0 |
| Simultâneos, antes | 53,93 | 20,2 | 76,2 | 0,639 | 0,115 | 0,794 | 17 / 0 | 1 / 93 / 0 |
| Simultâneos, depois | 54,64 | 17,1 | 73,2 | 0,555 | 0,111 | 0,719 | 17 / 34 | 3 / 93 / 0 |

O cenário individual apresentou piora nos percentis e na média de FPS. Com dois enxames o FPS ficou próximo ao original. Cada caso teve uma execução medida em servidor compartilhado, com carga variável. Os valores não permitem atribuir a variação exclusivamente à migração nem confirmar 60 FPS em hardware real. A coluna de sprites conta as três chaves novas; os Graphics originais não entram nela.

Nas três arenas, incluindo o [Templo Celestial](temple.json) de piso claro, a comparação entre revisões passou nos 206 registros e nos 159 passos com formigas por cenário. Os 91 pulsos produziram 91 contatos distintos com o texto esperado. Os estados finais de `Math.random` instrumentado e `Phaser.Math.RND` coincidiram em cada par. No primeiro disparo nasceram quatro e treze formigas. No segundo, o Antonio da direita encontra o esqueleto morto e o da esquerda produz três formigas. A [interrupção em Canvas](interrupt.json) passou nas três fases: zero sprites da família e zero listeners adicionais de `postupdate` após descarte. A pausa preservou o tempo das formigas e a retomada voltou a avançá-lo.

Controles negativos de `AntonioCombatFlow` em cópia temporária, uma alteração por execução: condicionar a validade ao sprite derrubou dois casos; acrescentar uma formiga, sete; trocar a origem X pelo hospedeiro, um; sortear uma posição extra, um; omitir a remoção dos listeners, cinco. Restaurada a fonte, os doze casos passaram. O `atlas:fx --check` confirmou o inventário. A saída do `tsc --noEmit` contém os mesmos 36 diagnósticos da base, incluindo `@mui/types` ausente e declarações sem uso.
