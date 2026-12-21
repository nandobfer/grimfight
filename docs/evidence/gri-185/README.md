# GRI-185 · Aventura A10

Abra `/?preview=a10` no servidor de desenvolvimento, escolha **Jogar → Aventura** e entre na Dark Dungeon média. Em **Prévia · Grupo**, adicione os companheiros, aproxime o grupo do combate, aplique ferimentos e complete os recursos. Aponte para o inimigo. Use **C** fora do confronto para alternar as posturas. A [matriz de ataques, funções, traits e equipamentos](../../../aicontext/game-adventure-heroes-a10.md) complementa os registros abaixo.

## Revisão 1

- `AdventureA10Channels.browser.test.cjs`, seed 182, dois Chromium: a rolagem 95 de Rodolfo causou perda de 147,64 de vida no alvo principal e liberou a conjuração. Um traçado foi observado em cada tela. Ambas exibiram o canal de `summon:1` para o ator 20 e descartaram o feixe, a origem e o receptor ao final.
- `KITS=saulo` em `AdventureA10Solo.browser.test.cjs`, seed 42: [travessia](a10-gas.webm) e [captura](saulo.png). Saulo atravessou o alvo com movimento pelo teclado. O teste observou a nuvem no percurso, o efeito periódico e 464,50 de dano de Poison Gas. O segundo alvo no raio, separado por uma divisória de teste na consulta de linha de visão, perdeu zero de vida. A divisória é lógica e não aparece no vídeo.
- `AdventureA10Cleave.test.ts`: checkpoint imediatamente antes e depois do impacto, restauração do tempo e um único acerto por execução. `AntonioCombatFlow.test.ts`: percurso em U, pulso sem contato descartado, reencontro e remoção no fim da duração.

## Gravações do Chromium

- [Solo, seed 42](a10-solo.webm): 12 heróis e quatro posturas adicionais. O roteiro troca o herói e arma uma luta por cenário. Mede conjurações, dano, cura, escudo e invocações. Para Dranho exige dano do canal. Saulo recebe a cura de Toxic Overdrive; o alvo parado não sofreu dano do gás na amostra solo.
- [Anfitrião](a10-coop.webm) e [convidado](a10-coop-j2.webm), seed 182: duas instâncias Chromium, sinalização local de teste, três formações com quatro NPCs. O teste compara identidade e variante das invocações e a ordem dos resultados, incluindo a rolagem máxima de Rodolfo. A formação é conferida nas duas telas. A gravação não mede a latência de uma conexão pela internet.
- [Retomada](a10-retomada.webm) · [captura](retomada.png): salvar durante a forma de urso com Zairon, Jacrost e Saulo, recarregar a página e continuar sozinho. O teste compara forma, limite do tempo restante, ID, variante e mestre do esqueleto.

| Solo | Observação | NPC: anfitrião / convidado |
|---|---|---|
| [Zairon](zairon.png) | Esqueleto ativo | [J1](grupo-zairon-0.png) / [J2](grupo-zairon-1.png) |
| [Helyna](helyna.png) | Cura, [fúria](helyna-front.png) e [energia](helyna-middle.png) | [J1](grupo-helyna-0.png) / [J2](grupo-helyna-1.png) |
| [Chichi](chichi.png) | Clone de proteção, [cura](chichi-back.png) e [ofensiva](chichi-middle.png) | [J1](grupo-zairon-0.png) / [J2](grupo-zairon-1.png) |
| [Melo](melo.png) | Cura própria e dano | [J1](grupo-antonio-0.png) / [J2](grupo-antonio-1.png) |
| [Jacrost](jacrost.png) | Escudo após o impacto | [J1](grupo-zairon-0.png) / [J2](grupo-zairon-1.png) |
| [Melisandre](melisandre.png) | Conjuração e ataque | [J1](grupo-zairon-0.png) / [J2](grupo-zairon-1.png) |
| [Dranho](dranho.png) | Dano contínuo | [J1](grupo-helyna-0.png) / [J2](grupo-helyna-1.png) |
| [Silvia](silvia.png) | Correntes e dano | [J1](grupo-helyna-0.png) / [J2](grupo-helyna-1.png) |
| [Saulo](saulo.png) | Cura durante a aceleração e [dano das nuvens](a10-gas.webm) | [J1](grupo-helyna-0.png) / [J2](grupo-helyna-1.png) |
| [Antonio](antonio.png) | Mordida, cura e enxame | [J1](grupo-antonio-0.png) / [J2](grupo-antonio-1.png) |
| [Rodolfo](rodolfo.png) | Magia e dano | [J1](grupo-antonio-0.png) / [J2](grupo-antonio-1.png) |
| [Sorita](sorita.png) | Dado e dano | [J1](grupo-antonio-0.png) / [J2](grupo-antonio-1.png) |

- [Artefato de Sorita](a10-artefato.webm) · [captura](artefato.png): na seed 42, a morte `15:0` com face 100 deixou uma cópia de Rapid Fire Cannon no chão. O roteiro confere o ID, o catálogo e o registro de uma única rolagem no save.

No segundo ensaio cooperativo, 14 quadros com quatro NPCs tiveram média de 5.038 bytes e pico de 5.907 bytes. Os campos `special` e `forms` juntos tiveram média de 374 bytes e pico de 564 bytes. São tamanhos do JSON UTF-8 antes do transporte.

## Reprodução

Com `pnpm dev-nolog --port 5186` e os navegadores do Playwright instalados, rode na raiz:

```sh
PREVIEW_URL=http://127.0.0.1:5186 CHROMIUM_GUEST=1 pnpm exec node --test --test-concurrency=1 __tests__/game-adventure/AdventureA10*.browser.test.cjs
pnpm exec vitest run AdventureA10 AdventureFloor JacrostCombatFlow AntonioCombatFlow AdventurePartyMultiplayer
```

`ADVENTURE_SHOTS` define a pasta para capturas e vídeos. `KITS` restringe o roteiro solo, por exemplo `KITS='helyna:front chichi:back'`. A prévia usa armazenamento separado. O teste de recompensas força a face pela prévia. O Vitest cobre também coleta concorrente, fila, restauração, preservação da sequência de loot e equipamento dos artefatos.
