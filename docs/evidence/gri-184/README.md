# GRI-184 · Validação A09

Em `/?preview=a09`, Chromium em modo Canvas, [ensaio solo](solo.webm) com seed 42: troca de herói, equipamento pelo comando de depuração, reposicionamento, recarga, movimento lateral e mira pelo mouse. O teste exige perda de vida real atribuída ao herói e grava o andar durante o combate. As capturas preservam o tamanho da viewport. As gravações foram compactadas para consulta e não servem para medir quadros de impacto.

| Captura solo | Item | Traits de referência | Dupla: anfitrião / convidado | NPCs adicionados |
| --- | --- | --- | --- | --- |
| [Jadis](jadis.png), [Reno](reno.png) | Shojin / Guinsoo | Winter, Sorcerer / Sniper | [Jadis](cooperativo/jadis.webm) / [Reno](cooperativo/jadis-j2.webm) | Statikk, Vania |
| [Statikk](statikk.png), [Vania](vania.png) | Guinsoo / Deathblade | Swift / Attacker | [Statikk](cooperativo/statikk.webm) / [Vania](cooperativo/statikk-j2.webm) | Yue, Banguela |
| [Yue](yue.png), [Banguela](banguela.png) | Shojin / Rabadon | Arcanist / Incendiary | [Yue](cooperativo/yue.webm) / [Banguela](cooperativo/yue-j2.webm) | Freud, Nala |
| [Freud](freud.png), [Nala](nala.png) | Infinityedge / Jeweledgauntlet | Sniper / Poisoner | [Freud](cooperativo/freud.webm) / [Nala](cooperativo/freud-j2.webm) | Rokmora, Robilton |
| [Rokmora](rokmora.png), [Robilton](robilton.png) | Warmog / Nashor | Druid / Arcanist | [Rokmora](cooperativo/rokmora.webm) / [Robilton](cooperativo/rokmora-j2.webm) | Lucio, Maricuri |
| [Lucio](lucio.png), [Maricuri](maricuri.png) | Archangelstaff / Rabadon | Poisoner / Sorcerer | [Lucio](cooperativo/lucio.webm) / [Maricuri](cooperativo/lucio-j2.webm) | Jadis, Reno |

As seis duplas passaram na seed 182. O teste confere dano dos dois humanos e dos NPCs no anfitrião e a presença dos NPCs no convidado. Os vídeos iniciam ao abrir cada navegador. As traits na tabela identificam interações a observar; o ensaio não força cada estágio.

`AdventureA09Resume.browser.test.cjs` passou com dois grupos de seis na seed 42. Pausa após iniciar as ações, grava, recarrega a página e compara as ações e disparos serializados no evento `game-ready`. Essa comparação cobre o instante salvo. Fases posteriores, reconexão durante efeitos e a descida em combate não foram verificadas individualmente para todos os kits.

Para reproduzir, execute `pnpm dev-nolog` e aponte `PREVIEW_URL` para o servidor. Com Chromium disponível, rode `pnpm exec node --test __tests__/game-adventure/AdventureA09*.browser.test.cjs` com `LOCAL_SIGNAL=1` e `CHROMIUM_GUEST=1`. `ADVENTURE_SHOTS` habilita gravação; use pastas distintas para solo e cooperativo. `HEROES` e `PAIR` filtram os ensaios.

Verificação técnica: build e inventários passaram. A execução global do Vitest teve seis arquivos com falhas; os seis passaram ao repetir após correções e com prazo ampliado para os exportadores. O TypeScript com as regras de declarações não usadas habilitadas acusa pendências também presentes na base.

Pendente de conferência visual: comparação individual com Torre e A01, toque em aparelho, sobreposição de pés em cada quadro, fechamento durante o voo nos dois clientes e sincronismo de todos os efeitos breves. Não há medição de FPS ou tráfego neste ensaio.
