import { categories, readCatalog } from "../game/catalog";
import type { Category } from "../game/types";
import { useGame } from "../game/useGame";
import puzzleData from "../game/puzzles.json";
import { GestureControl } from "./GestureControl";
import { PuzzleBoard } from "./PuzzleBoard";
import { AttemptVideo } from "./AttemptVideo";
import { GameGuide } from "./GameGuide";

const puzzles = readCatalog(puzzleData);
const labels: Record<Category, string> = {
  numeric: "Číselné rovnosti",
  roman: "Rímske čísla",
  logic: "Logické úlohy",
};

export function IntegrationApp() {
  const { game, state } = useGame(puzzles);
  const { puzzle, attempt } = state;
  const layout = state.view === "solution" ? puzzle?.solutions[0] : attempt?.occupied;

  return (
    <main>
      <header className="game-interface">
        <h1>Zápalkové hlavolamy</h1>
        <p>Presúvaj zápalky a vyrieš číselné, rímske alebo logické hlavolamy.</p>
      </header>
      <GameGuide />
      <div className="game-interface">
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
            <PuzzleBoard key={puzzle.id} game={game} puzzle={puzzle} attempt={attempt} layout={layout}
              disabled={state.locked || state.solved || state.view === "solution"} />
            <p>Prijaté ťahy: {attempt.history.length}</p>
            {state.solved && <p role="status">Úloha je vyriešená.</p>}
            {state.view === "hint" && <p role="status">{puzzle.hint}</p>}
            {state.view === "solution" && <p role="status">Ukážka riešenia</p>}
            <div className="actions">
              <button type="button" disabled={state.locked || state.solved} onClick={game.showHint}>Pomoc</button>
              <button type="button" disabled={state.locked || state.solved} onClick={game.showSolution}>Riešenie</button>
              {state.view && <button type="button" onClick={game.closeView}>Zavrieť</button>}
              <button type="button" disabled={state.locked} onClick={game.reset}>Obnoviť úlohu</button>
              <button type="button" disabled={state.locked || !state.canGoPrevious} onClick={game.previous}>Predchádzajúca úloha</button>
              <button type="button" disabled={state.locked || !state.canGoNext} onClick={game.next}>Ďalšia úloha</button>
              {attempt.history.length > 0 && <AttemptVideo key={puzzle.id} puzzle={puzzle} attempt={attempt}
                disabled={state.locked || state.view === "solution"} />}
            </div>
          </section>
        ) : <p>Vyber kategóriu a začni hrať.</p>}
      </div>
    </main>
  );
}
