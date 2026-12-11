import { useState } from "react";
import { categories, readCatalog } from "../game/catalog";
import type { Category, Puzzle } from "../game/types";
import type { GameController, GameSnapshot } from "../game/controller";
import { useGame } from "../game/useGame";
import puzzleData from "../game/puzzles.json";
import { GestureControl } from "./GestureControl";

const puzzles = readCatalog(puzzleData);
const labels: Record<Category, string> = {
  numeric: "Číselné rovnosti",
  roman: "Rímske čísla",
  logic: "Logické úlohy",
};

function Board({ puzzle, layout }: { puzzle: Puzzle; layout: readonly string[] }) {
  return (
    <svg className="board" viewBox="0 0 100 100" role="img" aria-label="Rozloženie zápaliek">
      {puzzle.slots.map(slot => layout.includes(slot.id) && (
        <g key={slot.id} transform={`translate(${slot.x} ${slot.y}) rotate(${slot.angle})`}>
          <line x1="-5" x2="5" stroke="#794d2c" strokeWidth="1.25" />
          <circle cx="4.3" r="1.2" fill="#922e23" />
        </g>
      ))}
    </svg>
  );
}

function MoveControls({ game, state }: { game: GameController; state: GameSnapshot }) {
  const [pickedFrom, setPickedFrom] = useState("");
  const [pickedTo, setPickedTo] = useState("");
  if (!state.attempt || !state.puzzle) return null;

  const { occupied } = state.attempt;
  const empty = state.puzzle.slots.filter(slot => !occupied.includes(slot.id));
  const from = occupied.includes(pickedFrom) ? pickedFrom : "";
  const to = empty.some(slot => slot.id === pickedTo) ? pickedTo : "";
  const move = { from, to };

  function place() {
    const placement = game.beginMove(move);
    if (!placement) return;
    try {
      placement.place();
      setPickedFrom("");
      setPickedTo("");
    } finally {
      placement.finish();
    }
  }

  return (
    <fieldset disabled={state.locked || state.solved || state.view === "solution"}>
      <legend>Presun zápalky</legend>
      <label>Zdrojový slot
        <select value={from} onChange={event => setPickedFrom(event.target.value)}>
          <option value="">Vyber zápalku</option>
          {occupied.map(id => <option key={id}>{id}</option>)}
        </select>
      </label>
      <label>Cieľový slot
        <select value={to} onChange={event => setPickedTo(event.target.value)}>
          <option value="">Vyber voľný slot</option>
          {empty.map(slot => <option key={slot.id}>{slot.id}</option>)}
        </select>
      </label>
      <button type="button" disabled={!game.canPreview(move)} onClick={place}>Presunúť</button>
    </fieldset>
  );
}

export function IntegrationApp() {
  const { game, state } = useGame(puzzles);
  const { puzzle, attempt } = state;
  const layout = state.view === "solution" ? puzzle?.solutions[0] : attempt?.occupied;

  return (
    <main>
      <h1>Zápalkové hlavolamy</h1>
      <p>Skúšobné rozhranie herného jadra</p>
      <nav aria-label="Kategórie úloh">
        {categories.map(category => (
          <button key={category} type="button" disabled={state.locked}
            aria-pressed={state.category === category} onClick={() => game.select(category)}>
            {labels[category]}
          </button>
        ))}
      </nav>
      {!state.storageAvailable && <p role="status">Prehliadač neukladá priebeh hry.</p>}
      <GestureControl game={game} />
      {puzzle && attempt && layout ? (
        <section>
          <h2>{puzzle.prompt}</h2>
          <Board puzzle={puzzle} layout={layout} />
          <p>Prijaté ťahy: {attempt.history.length}</p>
          {state.solved && <p role="status">Úloha je vyriešená.</p>}
          {state.view === "hint" && <p role="status">{puzzle.hint}</p>}
          {state.view === "solution" && <p role="status">Ukážka riešenia</p>}
          <div className="actions">
            <button type="button" disabled={state.locked} onClick={game.showHint}>Pomoc</button>
            <button type="button" disabled={state.locked} onClick={game.showSolution}>Riešenie</button>
            {state.view && <button type="button" onClick={game.closeView}>Zavrieť</button>}
            <button type="button" disabled={state.locked} onClick={game.reset}>Obnoviť úlohu</button>
            <button type="button" disabled={state.locked || !state.solved} onClick={game.next}>Ďalšia úloha</button>
          </div>
          <MoveControls key={puzzle.id} game={game} state={state} />
        </section>
      ) : <p>Vyber kategóriu a začni hrať.</p>}
    </main>
  );
}
