import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { Attempt, Puzzle } from "../game/types";
import { playableReplay } from "./encodeReplay";
import { buildReplay } from "./replayTimeline";

type VideoState = { phase: "working" | "error" } | { phase: "ready"; url: string; extension: string };

export function AttemptVideo({ puzzle, attempt, disabled }: { puzzle: Puzzle; attempt: Attempt; disabled: boolean }) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const request = useRef<AbortController | null>(null);
  const url = useRef<string | null>(null);
  const [video, setVideo] = useState<VideoState | null>(null);

  const release = useCallback(() => {
    request.current?.abort();
    request.current = null;
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = null;
  }, []);

  useEffect(() => release, [release]);

  async function prepare() {
    if (request.current || !dialog.current) return;
    dialog.current.showModal();
    setVideo({ phase: "working" });
    const controller = new AbortController();
    request.current = controller;

    try {
      const file = await playableReplay(buildReplay(puzzle, attempt.history), controller.signal);
      if (controller.signal.aborted) return;
      url.current = URL.createObjectURL(file);
      setVideo({ phase: "ready", url: url.current, extension: file.type.startsWith("video/mp4") ? "mp4" : "webm" });
    } catch {
      if (!controller.signal.aborted) setVideo({ phase: "error" });
    }
  }

  function close() {
    release();
    setVideo(null);
  }

  return (
    <>
      <button type="button" className="wide-action icon-button watch-video" disabled={disabled} onClick={prepare}>
        <span className="play-symbol" aria-hidden="true" />
        Pozrieť video
      </button>
      <dialog ref={dialog} className="attempt-video" aria-labelledby={titleId} onClose={close}>
        <h2 id={titleId}>Video pokusu</h2>
        {video?.phase === "working" && <p role="status">Pripravuje sa video…</p>}
        {video?.phase === "error" && <p role="alert">V tomto prehliadači sa video nepodarilo vytvoriť.</p>}
        {video?.phase === "ready" && <video src={video.url} controls playsInline aria-label="Záznam pokusu" />}
        <div className="actions">
          {video?.phase === "ready" && <a className="primary-button download-video" href={video.url}
            download={`spickipuzzles-${puzzle.id}.${video.extension}`}>Stiahnuť video</a>}
          <form method="dialog"><button type="submit">Zavrieť video</button></form>
        </div>
      </dialog>
    </>
  );
}
