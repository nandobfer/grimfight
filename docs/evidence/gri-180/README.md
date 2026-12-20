# GRI-180 · Economia da Aventura

## Reprodução

Em **Jogar → Aventura**, use Dark Dungeon, média, primeiro andar. Escolha Maximus, seed `42` no solo e `182` no cooperativo com Laherce. O anfitrião usa Chromium (1366×768), o convidado Firefox (1280×800). Os testes usam qualidade baixa. A sinalização da prévia local passou pelo nginx/njs da A04 e pelo Soketi compartilhado. As sessões usam WebRTC entre navegadores na mesma máquina.

| Cenário | Ação e resultado esperado | Registro |
|---|---|---|
| A · exploração | Abra o baú de tesouro da sala 8 com E, confira o saldo e colete os dois componentes. A segunda interação não repete o prêmio. | [Fechado](fechado.png) · [Saqueado](saqueado.png) · [Solo](expedicao.mp4) |
| B · equipamentos | Abra a mochila com I, selecione um item, arraste sobre o segundo, confirme a combinação e equipe. Compare os atributos e volte ao combate com Esc. | [Comparação](comparacao.png) · [Resultado](fusao.png) · [Ficha](ficha.png) |
| C · comércio | Interaja com o comerciante, compre a primeira oferta, tente uma compra acima do saldo e confirme uma venda. Com a mochila cheia, a compra deve ser recusada. | [Mapa](comerciante.png) · [Loja](loja.png) · [Saldo](saldo.png) · [Capacidade](cheia.png) |
| D · disputa | Dispute o mesmo baú, item e oferta. O ouro vai para ambos; o item pertence a um único jogador. Solte para o outro recolher e equipar. Feche a loja só no convidado e mova-o. | [Anfitrião](disputa.mp4) · [Convidado](disputa-j2.mp4) |
| E · retorno | Derrube a conexão e conceda ouro durante a reserva. Confira o saldo, equipamento, mochila, oferta vendida e painel fechado ao retornar. | [Anfitrião](retorno.mp4) · [Convidado](retorno-j2.mp4) |

### Revisão 1 · controles e resultados

- **Solo:** o teste aproxima os combatentes, elimina a variação e os críticos do esqueleto e dispara o mesmo impacto básico contra Maximus em combate. Antes de equipar Gargoyle Stoneplate, equipado e após remover, a perda de vida foi de 71,71875 → 51,796875 → 71,71875. Os números sobre Maximus foram 72 → 52 → 72. Depois, a fixture reduz a vida do inimigo para testar o crédito do abate. O solo ainda posiciona o herói junto aos objetos e prepara a mochila cheia.
- **Dupla:** `economyRoute.cjs` congela inimigos para isolar a navegação. Ambos saem da sala 7 com WASD, passam pelas portas 6 e 0 a leste e abrem o baú no desvio da sala 9. Use E com o cursor sobre o alvo. O teste atrasa o pedido do convidado até o anfitrião interagir com o mesmo objeto. Após a disputa, o anfitrião solta o item e o convidado recolhe a mesma cópia com E. Sigam ao sul pela porta 7 até a loja na sala 14. A disputa da oferta usa intenções simultâneas. Na saída, o teste retém comandos de deslocamento e atrasa a abertura da mochila para verificar a posição oficial e o descarte da previsão.
- **Retorno:** o teste adiciona uma cópia de Titan’s Resolve à mochila do anfitrião, equipa pela interface e aplica golpes até o crescimento. Confere a escala nos dois clientes, inclusive após interromper o pedido antes da entrega e a resposta após a cobrança. Na primeira queda, restaura deliberadamente a escala local do convidado ao tamanho inicial para exigir a recuperação pela rede. Remover o item restaura o tamanho original em ambos.
- **Vitest:** golpes reais verificam a perda de vida do atacante contra Bramble Vest com Night Edge e a do conjurador diante de Ionic Spark, com cobertura, sem cobertura e após remover a fonte.

### Revisão 2 · Ionic Spark

[Vídeo](ionic-spark.mp4) · [Medições da mesma execução](ionic-spark.json) · [Teste de navegador](../../../__tests__/game-adventure/AdventureEconomyIonicSpark.browser.test.cjs)

No Chromium em Canvas, seed 42, o teste posiciona um esqueleto e um segundo Maximus do mesmo lado de uma porta fechada. O segundo Maximus serve de alvo para Slam. O portador de Ionic Spark fica do outro lado, dentro do alcance. O teste prepara a cópia na mochila, equipa e remove pela interface, bloqueia ataques básicos e movimento do esqueleto e aguarda a regeneração normal de mana. Cada Slam consumiu a barra cheia e tirou vida do alvo.

| Slam | Situação do portador | PV perdidos pelo esqueleto | Número e impacto sobre o esqueleto |
|---|---|---:|---|
| 1 | Porta fechada | 0 | Nenhum |
| 2 e 3 | Porta aberta com E | 15 por vez | 15 e um novo `LightningHit` renderizado por vez |
| 4 | Porta aberta, item removido | 0 | Nenhum |

Prova de cobertura: em uma execução separada, o navegador recebeu `publishCast(null)` no lugar de `publishCast(positions)`. Slam atingiu o alvo, mas o teste falhou na primeira conjuração com porta aberta por falta de dano no esqueleto. Com a publicação original, as quatro verificações passaram.

## Verificações

Com a prévia Vite e a sinalização configuradas, execute a partir da raiz, com Chromium e Firefox do Playwright disponíveis:

```sh
pnpm test game-adventure game-items game-creatures game-arena game-run game-scene --maxWorkers 2
pnpm exec tsc --noEmit --noUnusedLocals false --noUnusedParameters false
PREVIEW_URL=http://127.0.0.1:18180 COOP=1 PROFILE=1 pnpm exec node --test --test-concurrency=1 __tests__/game-adventure/AdventureEconomy*.browser.test.cjs
```

As mutações temporárias de deduplicação, preservação da vida, descarte de ouvintes e bloqueio de conjuração produziram seis falhas. A restauração recuperou a suíte. Um caso adicional reproduziu a conversão de armadura incompleta de Titan com Quicksilver. A restauração das cargas agora precede a conversão na Aventura.

A regressão de navegador cobriu os três heróis, exploração, patrulha, comunicação, recuperação, reinício e retorno à Torre com o save intacto. No teste com perda e latência de 200 ms, a primeira execução mediu desvio de 3,09 px (limite inferior a 3 px). A repetição isolada passou com 0,017 px, mantendo o limite original.

Vitest: 2.656 testes em 180 arquivos, incluindo 16 de economia. TypeScript passou com as opções acima. Solo, disputa e retorno passaram em Canvas. Após timeouts na inicialização, o teste passou a permitir 90 s para navegação e carregamento. Em WebGL por software (SwiftShader), a última execução anterior à revisão completou a combinação e equipagem, mas excedeu 60 s à espera do ouro da primeira morte. A validação completa nesse renderizador segue pendente.

## Desempenho observado

Amostras de 3,5 s no anfitrião em Canvas, com os dois navegadores sem GPU dedicada no servidor compartilhado. A primeira execução mediu 26,2 FPS durante exploração e 25,4 na loja (p95 do passo Phaser de 3,4 e 3,3 ms). A última mediu 11,4 e 5,0 FPS (p95 de 9,7 e 76,5 ms), com 2.986 e 2.021 bytes/s enviados pelos canais de dados. As amostras usam salas diferentes e a carga da máquina variou. Não permitem atribuir a queda à loja nem comprovar 60 FPS. Repetir em máquina com GPU e carga controlada.
