# GRI-113 v2 · Chain Lightning

**Statikk à esquerda, Rodolfo à direita.** Mesma posição e mesmo grupo nas duas execuções. A primeira imagem de cada descarga já contém todos os segmentos.

![Comparação das descargas](statikk-vs-rodolfo.webp)

| Comparação | Esquerda | Direita |
|---|---|---|
| [Statikk](statikk-before-after.webp) | Projétil da primeira prévia | Cadeia compartilhada |
| [Rodolfo](rodolfo-before-after.webp) | Graphics original | Graphics com pulsos do rig |
| [Alvo isolado](isolated.webp) | Statikk v1 | Statikk v2 |
| [Comprimento dos elos](chain.webp) | Grupo compacto | Grupo espaçado |
| [Combate simultâneo](combat.webp) | Statikk, Rodolfo e Megumin na v1 | Mesmos três na v2 |
| [Econômico](unlit.webp) | Combate v1 | Combate v2 |
| [WebGL](webgl.webp) | Statikk v2 | Rodolfo v2 |

As animações Canvas mostram os primeiros 30 passos a partir da ativação, com reprodução em câmera lenta (33 ms por quadro). O projétil antigo ainda está viajando ao fim do recorte; a medição cobre os 60 passos completos. A comparação WebGL alterna três amostras (passos 2, 12 e 21). WebGL via SwiftShader em Chromium, sem medição de GPU física.

## Resultado

- A referência anterior é a v1 revisada deste worktree, capturada antes da extração. Na cena espaçada, os cinco danos do Statikk passaram dos passos 10, 17, 27, 33 e 38 para o instante do básico que ativa a passiva. O caminho passou a ser o do Rodolfo: índices 0 → 1 → 2 → 3 → 4. Os dois preservaram seus respectivos valores brutos, com críticos desativados na reprodução.
- O Rodolfo manteve a ordem, os danos, as âncoras e o momento da descarga. Os canais continuam com 7, 3 e 1,2 px. O antigo círculo de contorno agora integra o atlas. Os dois personagens desenharam seis pulsos (origem e cinco alvos), cinco clarões de dano e nenhum projétil elétrico. Juntos, produziram dez contatos imediatos.
- Com passo fixo de 1/60 s, término observado do clarão / remoção da cadeia: 14 / 24 passos a 1×, 7 / 13 a 2×, 10 / 15 acelerando no passo 6 e 14 / 21 acelerando no passo 18. O tween original e o novo terminam no mesmo passo. Nenhuma cadeia ou contato ativo ao fim dos cenários v2.
- `performance.json` registra luzes totais no disparo (inclui as quatro do cenário), pico de clarões, objetos elétricos e Graphics restantes, e tempo de processamento em ms incluindo capturas. O custo inclui cópia do canvas e codificação, portanto não estima FPS do jogo. `chainlightning` e `lightninghit` somam 124.624 bytes RGBA; inventário completo com tocha: 6.009.668 bytes.

## Reprodução

1. Sirva a v1 revisada em `pnpm dev-nolog --port 7413 --strictPort`. Copie `combat-check.mjs` para um diretório temporário com Playwright 1.65.1 e Chromium. Nesse diretório execute `pnpm exec node combat-check.mjs before` e `pnpm exec node combat-check.mjs before webgl`. Guarde os arquivos brutos no diretório temporário.
2. Sirva a v2 na mesma porta, execute os mesmos comandos com `after`. Para revisar somente a versão atual, bastam esses dois comandos. A sonda controla o passo do jogo, posições, sorteio de Chain Lightning e variação de dano; chama `landAttack` três vezes e `castAbility` no Rodolfo. Os testes de rig verificam separadamente a ativação pela animação. A sonda observa `takeDamage`, os traços reais e os sprites em cena.
3. Para a auditoria de dano, sirva o commit `b4d8e2d2` na porta 7414 e a versão corrigida na 7413, com dependências próprias em cada diretório. Execute `pnpm exec node combat-check.mjs base` e `pnpm exec node combat-check.mjs final`. Repita com `webgl` como segundo argumento. Essas execuções dispensam imagens e medem a vida imediatamente antes e depois de cada `takeDamage`.
4. Com os conjuntos brutos, execute na raiz `pnpm exec node docs/evidence/gri-113/v2/preview-check.mjs <diretório-temporário>`. O comparador valida os eventos, a geometria, o descarte e a cadência antes de montar as imagens. Use `--check-only` para gerar só a auditoria, sem reexportar as capturas. `combat-before.json` e `combat-after.json` contêm os resultados nas duas modalidades. Cada evento registra passo, habilidade, índice do alvo e dano de entrada.

## Revisão da versão 2

Em [damage-audit.json](damage-audit.json), a quinta coluna é a perda real de vida. A comparação cobre alvo isolado, grupo espaçado, combate simultâneo e Econômico. Cada sequência é verificada na ordem observada. Para Rodolfo, todos os campos devem coincidir com a base. Para Statikk, exige-se passo zero e a sequência do Rodolfo original na mesma disposição, preservando o dano bruto e a perda de vida do Statikk original por índice do salto. No grupo espaçado, o antigo projétil seguia 0 → 4 → 1 → 2 → 3; a cadeia instantânea segue 0 → 1 → 2 → 3 → 4. As diferenças de rota e instante são as previstas em D1, D2 e D7. O teste de perda de alvo em `StatikkRigAtlas.test.ts` também exige que um ataque já iniciado conte para a passiva mesmo que o alvo desapareça antes do impacto.
