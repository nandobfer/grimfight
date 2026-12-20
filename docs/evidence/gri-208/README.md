# GRI-208 · Sinergizer

## Torre Infinita no Chromium

Com `pnpm dev-nolog` em execução, use `PREVIEW_URL=http://127.0.0.1:15208 EVIDENCE=docs/evidence/gri-208 pnpm exec node --test __tests__/game-ui/Sinergizer.browser.test.cjs`, ajustando a porta da prévia. `CHROMIUM_PATH` é opcional. O teste usa um contexto limpo, Canvas e viewport de 1400 × 850. O sorteio é controlado somente ao criar a oferta inicial.

1. [Bigorna](bigorna.png): continuar a partida com a oferta aberta preservou o nome Sinergizer: Arcanist e a descrição.
2. [Mochila](mochila.png): o resgate entregou a mesma variante na coluna de artefatos. O tooltip identifica a concessão e a regra de sobreposição.
3. [Equipamento](equipado.png) e [integrantes](integrantes.png): arrastar para Maximus ativou Arcanist com Freud. O avatar de Maximus aparece ao fim da lista, em cores. O núcleo violeta e os três engastes coloridos distinguem o ícone na mochila e sobre o portador.
4. [Ficha de Grok](ficha.png): a transferência por arraste de Maximus para Grok seguida de nova continuação manteve Freud e Grok na sinergia. O [tooltip da ficha](ficha-integrantes.png) exibiu o retrato de Grok uma vez. Com a última fonte removida, a linha e o tooltip desapareceram da ficha; o tooltip do indicador manteve Freud e deixou de listar Grok.
5. [Remoção](removido.png): com a ficha aberta, retirar a cópia removeu Arcanist da ficha e deixou somente Freud no indicador. Reequipar voltou a exibir o trait na ficha e no indicador.

O teste também confirmou que banco, venda e fusão devolvem a mesma instância à mochila. O catálogo da Aventura excluiu a chave e a restauração recusou um equipamento inserido artificialmente no transporte.

## Regressões automatizadas

`RIG_PORTRAIT_SAMPLE=dranho pnpm test --maxWorkers=4 --testTimeout=90000`: 6.492 passaram, 59 ignorados, nenhuma falha. A execução final usou a amostra de retrato da CI; a exportação completa de retratos passou na primeira execução. Três testes de FX que excederam o limite padrão passaram com o tempo ampliado. Os três cenários de Chromium em `ItemAnvilModal.browser.test.cjs` e `Sinergizer.browser.test.cjs` passaram em sequência, incluindo a reabertura da bigorna de augment e a entrega de recompensas simultâneas.

- `Sinergizer.test.ts`: sorteio pelo catálogo completo, metadados, apresentação e reconstrução sem novo sorteio.
- `SinergizerIntegration.test.ts`: pertencimento em todo o catálogo, efeitos, duas unidades de mesmo nome, transferência recusada, sobreposição, recorde, transferência e reordenação com releitura do lote real. O equipamento anterior permaneceu visível no armazenamento durante o lote; após o commit, uma nova instância de `RunPersistence` leu o novo portador e a nova ordem da mochila.
- Revisão 1: 684 testes passaram em 39 arquivos e o cenário Chromium passou. Antes da correção, Maximus com Quicksilver e depois Striker’s Flail passava de 55% para 70% de crítico quando Grok ativava Colossi. Restaurada a ordem da Torre, o crítico se manteve em 55% e a vida máxima aumentou somente pelo bônus de Colossi. Em Freud, Quicksilver antes ou depois de Sinergizer: Colossi resultou em 35% de crítico, preservando o ganho de armadura. Os testes derivam os bônus do patamar vigente.
- `SinergizerPersistence.test.ts`: pedido de gravação, alteração com o lote aberto, interrupção da escrita, recuperação e releitura. Substituir temporariamente o produtor por um JSON capturado antes da transferência deixou a cópia em Maximus na releitura e falhou a asserção que exigia Grok. Restaurado o produtor, o caso passou. As ofertas de andar e augment foram restauradas e resgatadas separadamente.
- A geração oficial do Item Rig acrescentou somente `sinergizer.png`. A verificação de bytes passou. O build de produção e os inventários de `public` e `dist` passaram. O compilador estrito continua reportando as mesmas declarações sem uso da base (`TS6133`).
