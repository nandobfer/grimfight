# Geração

`pnpm test DungeonThemes --testTimeout=180000`: 8 temas × 3 tamanhos × 1.000 plantas e uma contingência por combinação. Seeds 0 a 998 e 4294967295, andar rotativo entre 1 e 13. Zero falhas de conectividade na rodada final. A regressão inicial de curva estreita do Covil (seed 0, andar 2 na contingência) permanece coberta. A galeria usa interseções de quatro células abertas. O teste verifica portão fechado, comércio, baús, piso alcançável e separação entre canais e piso. O Covil não gera canais de abismo; nenhum canal removido nesse tema.
