# GRI-265 · Luna

## Revisão artística v3

[Comparação 1×](comparison.png) · [Comparação 4×](comparison-4x.png) · [Retratos](portraits.png) · [Ataques](attacks.png) · [Efeitos](fx.png)

![Luna anterior, Luna revisada e Godric](portraits.png)

Na folha de ataques, cada trio mostra preparação, impacto e recuperação, de frente, costas e perfil. As duas últimas linhas mostram a alternância das lâminas.

Linhas: Sacerdotisa anterior (`40c891a0`), nova Sacerdotisa, Caçadora, Guerreira e Godric (`52a00a9b`). Colunas: frente, costas, perfil, caminhada, ataques e conjuração. Compare na mesma escala. As folhas completas abaixo mostram antecipação, impacto e recuperação. Na prévia, confira a tiara, o contraste do cabelo, a empunhadura do cajado, a tensão da corda e o cruzamento das lâminas ao virar.

Na folha de efeitos, cada linha mostra um clipe completo: flecha, flecha arcana, orbe, rastro, Eclipse, escudo, Bênção e impacto. O tamanho das células é uniforme para inspeção; a escala em jogo segue a geometria de combate.

As folhas `*-sheet-1x.png` e `*-sheet-4x.png` mostram as três formas exportadas pelo Creature Rig. `luna-portrait-sizes.png` mostra o retrato da Sacerdotisa nas escalas de uso.

## Medições isoladas

- `eclipse.json`: duas conjurações com regeneração em combate. Cada entrada registra mana no gatilho e após o gasto, tipo de dano, perda de vida, número enviado ao HUD, total acumulado de instâncias distintas do corte, escudo concedido, tempo de combate decorrido e saldo na expiração. A arena de teste usa um substituto do Phaser.
- `replica.json`: tamanho do quadro rápido de voo (`bytes`), segmentos reconstruídos no convidado, impactos e efeitos Holy no anfitrião, tamanho do quadro de impacto (`impactFrameChars`) e contagem conjunta de mensagens de controle e estado (`messages`). O teste usa `snapshot(false)` com Luna, uma vítima e um aliado ferido, duas salvas sobrepostas e o `HolyHit` real. `quiverHeals` e `quiverHealthRestored` medem as curas da Arcane Gunblade pelas flechas extras, excluindo os ataques básicos. O transporte simulado contabiliza os fragmentos na mesma janela de um segundo, sem abrir uma sessão de rede.
- Para repetir, defina `LUNA_EVIDENCE` com um identificador novo e execute separadamente `pnpm exec vitest run __tests__/game-creatures/LunaCombat.test.ts` e `pnpm exec vitest run __tests__/game-adventure/AdventureLunaReplication.test.ts`.
- Ataques conferidos: Guerreira corpo a corpo, Caçadora com flecha física e Sacerdotisa com orbe Holy. As flechas da Aljava têm impacto Holy independente.
- Mutações detectadas e revertidas: ignorar a faixa confirmada, aceitar um inimigo adjacente, seguir o protegido antes da física e duplicar as flechas na retomada.
- Eclipse v2: os testes também detectaram dano físico no corte, ausência de expiração, desconto do valor já absorvido, renovação de parcelas anteriores, reinício da duração ao carregar e permanência do ouvinte após o vencimento. Todas as mutações foram revertidas.

## Conferência pendente na prévia

1. Comprar Luna por clique e por arraste. Reservar, convocar e fundir cópias. Com a ficha aberta, trocar de faixa diretamente e por troca com outra unidade. Comparar silhuetas e barras em escala real, antes e depois da rodada.
2. Observar frente, perfil e costas na antecipação, impacto e recuperação. Conferir a ponta das lâminas, a corda do arco, o cajado e a linha dos pés.
3. Na frente, agrupar inimigos ao redor de Luna. Comparar o limite do Eclipse com os atingidos. Conferir o corte Holy e o ataque básico físico, inclusive ao virar em movimento. Conferir a duração indicada na ficha, loja, taverna, seleção e ficha de companheiro. Acompanhar a expiração da esfera após três segundos de combate, também com dano parcial, velocidade acelerada e escudo de aliado. A Bênção mantém sua esfera. Na Aventura, pausar, salvar e retomar no meio da proteção; conferir o saldo e o tempo restante, inclusive na visão do convidado.
4. No meio, ativar Arcanist. Conferir a ausência da barra de mana, o crescimento das salvas, a curva de cada flecha e o redirecionamento ao morrer o alvo. Verificar se os núcleos coincidem com os contatos mesmo com inimigos adjacentes.
5. Atrás, ferir aliados com vidas máximas diferentes. Conferir cura e escudo no mesmo destinatário. Comparar os sons em combate com Debug → Sons.
6. Na Aventura, alternar pela ficha C como heroína e companheira, inclusive ferida. Pausar e retomar durante uma salva. Em uma partida cooperativa, comparar postura, disparos, impactos e sons nas duas telas.

A aprovação visual e sonora depende da prévia renderizada.

## V4 — cortes da Guerreira

Comparação com `8361c3a3` usando os recortes exportados e os deslocamentos dos JSONs. As animações são montagens dos atlas em velocidade nominal. A cena com esqueletos ilustra a geometria; o teste em partida continua no roteiro acima.

- [Ataques alternados e conjuração](cuts.gif): versão anterior acima e nova abaixo. Frente, costas, esquerda e direita. [Sequência 1×](cuts.png) e [4×](cuts-4x.png): leia três instantes por linha, da esquerda para a direita.
- [Eclipse em movimento](eclipse.gif): antes à esquerda e depois à direita. Dois esqueletos dentro do setor, um atrás e um além do alcance. [Sobreposição 1×](sector.png) e [4×](sector-4x.png).
- [Gume isolado](sweep.png) e [ampliação 4×](sweep-4x.png): quadros 1–5 e 6–10, cada bloco com a versão anterior acima da nova.

Em `LunaVisuals.test.ts`, cada um dos dez recortes foi recomposto e comparado ao original. Soma dos canais alfa no início, pico (quarto quadro) e fim: 1.052.317 → 1.472.789 → 55.413. Os dois reflexos avançaram de aproximadamente 0,03 a 1,37 radiano até o sétimo quadro. A composição é offline, recebe o gerador da camada e foi repetida com `Math.random` bloqueado. O runtime continua reproduzindo o atlas sem sorteios adicionais. O gesto não controla o instante de dano.

Na prévia, comparar também em velocidade acelerada e confirmar que os números de dano permanecem legíveis e que o retorno à preparação durante a conjuração libera a guarda.
