# GRI-51 — Jadis em rig 2D

Jadis usa o atlas por padrão. O retrato vem da pose frontal do mesmo rig, com um recorte que enquadra a coroa, o rosto e a gola. O menu de debug restaura a folha LPC e o portrait anteriores na mesma recarga.

## Identidade

O atlas segue a Feiticeira Branca de Nárnia (*O Leão, a Feiticeira e o Guarda-Roupa*), com base no filme de 2005 e dois traços do livro que ajudam a leitura em 64 px (pele branca como neve e boca vermelha): coroa de pontas de gelo, cabelo platinado puxado para trás numa trança longa, manto de pele branca com gola alta sobre vestido branco-prateado, sapatilhas prateadas e varinha longa de gelo com cabo dourado. O contorno azul-noite separa a figura clara do chão. A folha LPC antiga (bruxa de chapéu marrom) continua como visual legado só para a reversão; por isso a comparação lado a lado na prévia mostra identidades diferentes de propósito e serve para conferir tempo, impacto, pés e enquadramento.

## Tamanho e quadros

| Visual | Página | Textura RGBA | Arquivos | Quadros | Carga mediana |
| --- | ---: | ---: | ---: | --- | ---: |
| LPC | 832 × 3456 | 11.232 KiB | 339.770 B | 120 quadros distintos usados | 3.816,8 ms |
| Atlas | 879 × 282 | 968,3 KiB | 239.649 B (PNG + JSON) | 120 imagens distintas, 248 instâncias na reprodução | 2.870,0 ms |

O atlas reduz em **91,4%** a memória RGBA da página e fica abaixo do orçamento de 300 KB. A carga foi medida com cinco amostras por visual em Chromium headless com SwiftShader e Vite local, do início do loader até o evento `complete`, com URLs únicas por amostra. As amostras variam muito nesse ambiente (a rodada anterior mediu o atlas mais lento que o LPC), então a diferença de tempo não é conclusiva. O custo de GPU em hardware real (critério 7 da GRI-36) continua em aberto.

## Validação

- `pnpm atlas:creatures --check` verifica o atlas, os portraits e o inventário. Os assets de Dranho, Iago e Zombie continuam iguais.
- `pnpm test`: 2.456 aprovados, 1 pulado. Os testes de regressão falharam em cada mutação isolada e voltaram a passar após restaurar o código: retirar o sufixo `-rig` do caminho do atlas; retirar as linhas LPC do manifesto; exigir de novo a entrada de migração no registro; não tocar o casting ao canalizar; trocar a animação sem esperar o ataque em andamento; encerrar a canalização no fim da primeira de duas tempestades; manter a canalização pendente na morte; manter o ataque ao perder o alvo durante a tempestade; animar o corpo no recast do traço depois da morte; devolver o balanço da pelve à caminhada; exigir a linha de casting no manifesto.
- Sem a entrada de Jadis em `RIG_ATLAS_MIGRATIONS`, o jogo carrega, ela volta à folha LPC padrão e o avatar usa o portrait legado (`SorcererRigAtlas.test.ts`).
- Durante a Blizzard, Jadis toca o laço `casting` na direção do alvo (atlas e LPC) e volta ao idle quando a tempestade a libera. No Chromium, a chave observada foi `jadis-casting-<direção>` em laço, e depois `jadis-idle-<direção>`. Se a mana enche durante a antecipação de um ataque, a Blizzard surge na hora, mas o ataque termina e lança um único IceShard no quadro de impacto antes do laço começar. Com duas tempestades sobrepostas (recast do traço Sorcerer), o fim da primeira mantém o laço e os bloqueios; só o fim da última devolve o idle. Se Jadis morre entre o lançamento e o fim do ataque, ela fica congelada no idle, sem tocar o casting, e a tempestade segue até o fim do próprio tempo.
- Caminhada: nenhuma bota passa da linha dos pés em nenhuma vista (silhueta sem sombra nem efeitos, medida em supersample); o contorno nunca desce além do repouso (`JadisRig.test.ts`).
- A prévia no Chromium mostra [Jadis a 1×](preview-jadis-1x.webp) e [2×](preview-jadis-2x.webp), e todos os pilotos juntos a [1×](preview-pilotos-1x.webp) e [2×](preview-pilotos-2x.webp). Foram exercitados pausa, passo a passo, alinhamento e salto para o impacto. Os dois ataques LPC usam a mesma linha de spellcast; o atlas mostra dois gestos distintos e o mesmo ponto relativo de impacto.
- [Combate](battle.webp): Jadis ao lado de Dranho, Iago, Melo e Arthas, contra Zombie e Skeleton. A verificação usa o loader real e observa o lançamento de IceShard no impacto de cada ataque, a Blizzard na posição do alvo e a contagem de texturas/animações antes e depois de criar outra Jadis.
- O menu de debug alternou [atlas](reversal-atlas.webp) → [LPC](reversal-legacy.webp) → atlas, com as chaves da run idênticas depois de cada recarga. O histórico mostrou o portrait circular de 48 px correspondente em cada visual ([rig](history-atlas.webp), [legado](history-legacy.webp)).
- [Comparação dos portraits](portraits.webp): legado acima e rig abaixo, a 64, 48, 35, 30 e 20 px, mais a máscara circular.

Para repetir a verificação visual: `pnpm atlas:creatures --only jadis --sheet /tmp/opencode/jadis` gera as folhas de contato e de portrait. `jadis-check.mjs` usa Playwright 1.65.1 contra o servidor Vite deste checkout (`GF_URL`, padrão `http://127.0.0.1:7156/`) e grava as capturas e medições em `GF_OUT`. As medições observadas estão em [browser-check.json](browser-check.json). Em Docker use a imagem `mcr.microsoft.com/playwright:v1.65.1-noble`, com o servidor e o script acessíveis no mesmo container, como na [GRI-36](../gri-36/run-in-docker.sh).
