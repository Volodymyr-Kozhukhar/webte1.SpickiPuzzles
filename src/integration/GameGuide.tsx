import { useId, useRef, useState } from "react";
import type { ReactNode } from "react";

export function GameGuide({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const guideId = useId();
  const titleId = `${guideId}-title`;

  return (
    <>
      <div className="header-actions guide-action">
        <button ref={toggle} type="button" className="icon-button guide-toggle" aria-expanded={open} aria-controls={guideId}
          onClick={() => setOpen(current => !current)}>
          <span className="guide-symbol" aria-hidden="true">?</span> Návod
        </button>
        {children}
      </div>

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
        </ul>

        <h3>Dotyková obrazovka a gestá</h3>
        <p>Zápalku potiahni prstom na vyznačené miesto. Ak ju chceš najskôr otočiť, ťukni na ňu a použi{" "}
          <strong>Otočiť doľava</strong> alebo <strong>Otočiť doprava</strong>.</p>
        <p>Na telefóne stlač <strong>Zapnúť gestá</strong> vedľa tlačidla <strong>Návod</strong> a povoľ prístup k snímačom, ak si ho prehliadač vyžiada.
          Naklonenie telefónu doľava zobrazí riešenie. Dve krátke zatrasenia vrátia úlohu do pôvodného stavu.</p>

        <h3>Pomoc a ďalšie úlohy</h3>
        <p><strong>Nápoveda</strong> poradí, ako začať, <strong>Riešenie</strong> zobrazí správne rozloženie a{" "}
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
