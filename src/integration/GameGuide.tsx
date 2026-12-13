import { useId, useRef, useState } from "react";

export function GameGuide() {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const guideId = useId();
  const titleId = `${guideId}-title`;

  return (
    <>
      <button ref={toggle} type="button" className="guide-action guide-toggle" aria-expanded={open} aria-controls={guideId}
        onClick={() => setOpen(current => !current)}>
        <span className="guide-symbol" aria-hidden="true">?</span>
        Návod
      </button>

      <section id={guideId} className="guide-content" data-open={open} aria-labelledby={titleId}>
        <h2 id={titleId}>Návod na hru Zápalkové hlavolamy</h2>
        <p>Vyber si číselné rovnosti, rímske čísla alebo logické úlohy. Zápalky presúvaj a otáčaj tak,
          aby výsledok zodpovedal zadaniu. Dve zápalky sa môžu prekrížiť.</p>

        <h3>Myš</h3>
        <p>Podrž ľavé tlačidlo na zápalke a potiahni ju. Priesvitný náhľad ukáže, kam sa zápalka presunie.
          Tlačidlo uvoľni na vyznačenom voľnom mieste. Ak ho uvoľníš mimo platného miesta,
          zápalka zostane na pôvodnej pozícii.</p>

        <h3>Klávesnica</h3>
        <ul>
          <li>Pri ťahaní otočí každé stlačenie klávesu <kbd>Shift</kbd> zápalku o 90° v smere hodinových ručičiek.</li>
          <li><kbd>←</kbd> alebo <kbd>A</kbd> otočí zápalku o 45° doľava. <kbd>→</kbd>, <kbd>D</kbd> alebo{" "}
            <kbd>medzerník</kbd> ju otočí o 45° doprava. Podržaním klávesu sa otočenie o 45° opakuje.</li>
          <li><kbd>Esc</kbd> zruší ťahanie.</li>
          <li>Bez myši prejdi klávesom <kbd>Tab</kbd> na <strong>Presun pomocou zoznamu</strong> a otvor ho
            klávesom <kbd>Enter</kbd>. V poliach <strong>Zdrojový slot</strong> a <strong>Cieľový slot</strong>{" "}
            vyber zápalku a cieľ s požadovaným uhlom. Potom stlač <strong>Presunúť</strong>.</li>
        </ul>

        <h3>Dotyková obrazovka a gestá</h3>
        <p>Zápalku potiahni prstom na vyznačené miesto. Ak ju chceš najskôr otočiť, ťukni na ňu a použi{" "}
          <strong>Otočiť doľava</strong> alebo <strong>Otočiť doprava</strong>.</p>
        <p>Na telefóne stlač <strong>Zapnúť gestá</strong> a povoľ prístup k snímačom, ak si ho prehliadač vyžiada.
          Naklonenie telefónu doľava zobrazí riešenie. Dve krátke zatrasenia vrátia úlohu do pôvodného stavu.</p>

        <h3>Pomoc a ďalšie úlohy</h3>
        <p><strong>Pomoc</strong> ukáže nápovedu, <strong>Riešenie</strong> zobrazí správne rozloženie a{" "}
          <strong>Obnoviť úlohu</strong> vráti zápalky do pôvodných pozícií. Po vyriešení úlohy môžeš pokračovať
          cez <strong>Ďalšia úloha</strong>. Záznam svojich ťahov si môžeš prehrať a stiahnuť cez{" "}
          <strong>Pozrieť video</strong>.</p>

        <div className="guide-action guide-footer">
          <button type="button" className="primary-button" onClick={() => window.print()}>Vytlačiť návod</button>
          <button type="button" onClick={() => {
            setOpen(false);
            toggle.current?.focus();
          }}>Zavrieť návod</button>
        </div>
      </section>
    </>
  );
}
