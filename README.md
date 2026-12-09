# Zápalkové hlavolamy

Projekt WEBTE1 postavený na Reacte, TypeScripte a Vite. Herné jadro obsahuje 15 úloh v troch kategóriách, ukladá potvrdené ťahy a obnovuje rozpracovanú úlohu po návrate.

## Spustenie

Vyžaduje Node.js 24 alebo novší.

```sh
npm ci
npm run dev
npm test
```

Skúšobné rozhranie umožňuje vybrať kategóriu, presunúť zápalku výberom dvoch slotov a skontrolovať pomoc, riešenie a obnovenie úlohy. Slúži na kontrolu herného jadra pred pripojením finálnej hracej plochy.

## Zostavenie a offline režim

```sh
npm run build
npm run preview
```

Príkaz `build` overí typy, zostaví priečinok `dist/` a vytvorí service worker so zoznamom súborov zostavy. Pri nasadení nahrajte obsah `dist/` do priečinka školského webu. Na aktiváciu offline režimu je potrebná prvá úspešná návšteva cez HTTPS alebo localhost.

## Pripojenie hracej plochy

- `useGame(puzzles)` sprístupňuje stav a herné akcie. Stav obsahuje úlohu, obsadené sloty, potvrdené ťahy, stav vyriešenia a zámok.
- `game.canPreview(move)` kontroluje prenos pri výbere cieľového slotu. `game.beginMove(move)` ho prijme a uzamkne ovládanie počas animácie.
- Pri položení zápalky animácia zavolá `placement.place()`. Po skončení alebo prerušení animácie zavolá `placement.finish()`. Pri prerušení pred položením sa ťah nezapíše.
- Pre video použite `puzzle.initial` a `attempt.history`. História obsahuje aj potvrdené ťahy z obnoveného uloženia.
- Súradnice slotu označujú jeho stred na ploche 100 × 100 s počiatkom vľavo hore. Navrhovaná dĺžka zápalky je 10 jednotiek. Pri uhle 0° hlavička smeruje doprava.

## Použitie AI

Pri plánovaní, implementácii a kontrole kódu sme použili OpenAI Codex. Pracovné zadania sú v [AI_PROMPTS.md](AI_PROMPTS.md).
