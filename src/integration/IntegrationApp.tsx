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
const symbols: Record<Category, string> = { numeric: "1+2", roman: "Ⅳ", logic: "✦" };

export function IntegrationApp() {
  const { game, state } = useGame(puzzles);
  const { puzzle, attempt } = state;
  const layout = state.view === "solution" ? puzzle?.solutions[0] : attempt?.occupied;

  return (
    <main className="game-shell">
      <header className="game-interface game-brand">
        <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width="56" height="56" />
        <div>
          <h1>Zápalkové hlavolamy</h1>
          <p>Presúvaj a otáčaj zápalky, aby si vyriešil hlavolam.</p>
        </div>
      </header>
      <GameGuide />
      <div className="game-interface game-content">
        <nav className="categories" aria-label="Kategórie úloh">
          {categories.map(category => (
            <button key={category} type="button" disabled={state.locked}
              aria-pressed={state.category === category} onClick={() => game.select(category)}>
              <span className="category-symbol" aria-hidden="true">{symbols[category]}</span>
              {labels[category]}
            </button>
          ))}
        </nav>
        {!state.storageAvailable && <p role="status">Prehliadač neukladá priebeh hry.</p>}
        {puzzle && attempt && layout ? (
          <section className="play-area" aria-labelledby="puzzle-prompt">
            <div className="task-card">
              <h2 id="puzzle-prompt">{puzzle.prompt}</h2>
              <p className="move-count">Prijaté ťahy: {attempt.history.length}</p>
            </div>
            <div className="board-card">
              <PuzzleBoard key={puzzle.id} game={game} puzzle={puzzle} attempt={attempt} layout={layout}
                disabled={state.locked || state.solved || state.view === "solution"} />
            </div>
            <div className="task-controls">
              {state.solved && <p className="task-status task-status-solved" role="status">
                Úloha je vyriešená.
              </p>}
              {state.view === "hint" && <p className="task-status" role="status">{puzzle.hint}</p>}
              {state.view === "solution" && <p className="task-status" role="status">Ukážka riešenia</p>}
              <div className="puzzle-actions">
                <button type="button" disabled={state.locked || state.solved} onClick={game.showHint}>Pomoc</button>
                <button type="button" disabled={state.locked || state.solved} onClick={game.showSolution}>Riešenie</button>
                {state.view && <button type="button" className="wide-action" onClick={game.closeView}>Zavrieť</button>}
                <button type="button" className="wide-action" disabled={state.locked} onClick={game.reset}>Obnoviť úlohu</button>
              </div>
              <div className="puzzle-actions">
                <button type="button" disabled={state.locked || !state.canGoPrevious} onClick={game.previous}>Predchádzajúca úloha</button>
                <button type="button" className="primary-button" disabled={state.locked || !state.canGoNext} onClick={game.next}>Ďalšia úloha</button>
                {attempt.history.length > 0 && <AttemptVideo key={puzzle.id} puzzle={puzzle} attempt={attempt}
                  disabled={state.locked || state.view === "solution"} />}
              </div>
              <GestureControl game={game} />
            </div>
          </section>
        ) : <p>Vyber kategóriu a začni hrať.</p>}
      </div>
    </main>
  );
}
