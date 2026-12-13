import { boardStyle, boardView, matchHalfLength, matchStyle } from "./boardGeometry.ts";
import type { MatchPose } from "./boardGeometry.ts";
import { frameAt } from "./replayTimeline.ts";
import type { ReplayFrame, ReplayTimeline } from "./replayTimeline.ts";

const videoSize = 640;
const frameRate = 30;

function drawMatchStroke(context: CanvasRenderingContext2D, { from, to, y, width, color }: typeof matchStyle.gleam) {
  context.strokeStyle = color;
  context.lineWidth = width;
  context.beginPath();
  context.moveTo(from, y);
  context.lineTo(to, y);
  context.stroke();
}

function drawMatch(context: CanvasRenderingContext2D, pose: MatchPose, opacity = 1) {
  const { shaft, head, gleam } = matchStyle;
  context.save();
  context.globalAlpha = opacity;
  context.translate(pose.x, pose.y);
  context.rotate(pose.angle * Math.PI / 180);
  context.lineCap = "round";
  for (const stroke of shaft) drawMatchStroke(context, stroke);
  context.fillStyle = head.fill;
  context.strokeStyle = head.outline;
  context.lineWidth = head.outlineWidth;
  context.beginPath();
  context.arc(head.x, 0, head.radius, 0, Math.PI * 2);
  context.fill();
  context.stroke();
  drawMatchStroke(context, gleam);
  context.restore();
}

function drawFrame(context: CanvasRenderingContext2D, frame: ReplayFrame) {
  const { tileSize } = boardStyle;
  const { x: left, y: top, size } = boardView;
  context.fillStyle = boardStyle.background;
  context.fillRect(left, top, size, size);
  context.fillStyle = boardStyle.tile;
  context.beginPath();
  for (let y = 0; y < size; y += tileSize) {
    const start = y % (tileSize * 2) === 0 ? tileSize : 0;
    for (let x = start; x < size; x += tileSize * 2) context.rect(left + x, top + y, tileSize, tileSize);
  }
  context.fill();

  for (const slot of frame.guides ?? []) {
    context.save();
    context.translate(slot.x, slot.y);
    context.rotate(slot.angle % 180 * Math.PI / 180);
    context.globalAlpha = 0.7;
    context.strokeStyle = boardStyle.guide;
    context.lineWidth = boardStyle.guideWidth;
    context.lineCap = "round";
    context.setLineDash(boardStyle.guideDash);
    context.beginPath();
    context.moveTo(-matchHalfLength, 0);
    context.lineTo(matchHalfLength, 0);
    context.stroke();
    context.restore();
  }

  for (const slot of frame.matches) drawMatch(context, slot, slot.id === frame.picked ? 0.65 : 1);
  if (frame.preview) drawMatch(context, frame.preview, 0.55);
  if (frame.moving) drawMatch(context, frame.moving);
}

function startRecorder(stream: MediaStream): MediaRecorder {
  for (const mimeType of ["video/mp4", "video/webm;codecs=vp8", "video/webm", ""]) {
    if (mimeType && !MediaRecorder.isTypeSupported(mimeType)) continue;
    try {
      const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 1_500_000 });
      recorder.start();
      return recorder;
    } catch {
      // Some encoders report support but cannot start on the current device.
    }
  }
  throw new Error("No available video encoder.");
}

export async function encodeReplay(timeline: ReplayTimeline, signal: AbortSignal): Promise<Blob> {
  signal.throwIfAborted();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = videoSize;
  const context = canvas.getContext("2d", { alpha: false });
  if (!context || !canvas.captureStream || typeof MediaRecorder !== "function") {
    throw new Error("Video recording is unavailable.");
  }

  context.scale(videoSize / boardView.size, videoSize / boardView.size);
  context.translate(-boardView.x, -boardView.y);
  const draw = (time: number) => drawFrame(context, frameAt(timeline, time));
  draw(0);
  const stream = canvas.captureStream(frameRate);
  const stopTracks = () => stream.getTracks().forEach(track => track.stop());
  let recorder: MediaRecorder;
  try {
    recorder = startRecorder(stream);
  } catch (error) {
    stopTracks();
    throw error;
  }

  return new Promise((resolve, reject) => {
    const chunks: Blob[] = [];
    let frame = 0;
    let time = 0;
    let previous = performance.now();

    function cleanup() {
      cancelAnimationFrame(frame);
      signal.removeEventListener("abort", abort);
      document.removeEventListener("visibilitychange", syncVisibility);
      recorder.ondataavailable = recorder.onstop = recorder.onerror = null;
      stopTracks();
    }

    function abort() {
      if (recorder.state !== "inactive") recorder.stop();
      cleanup();
      reject(signal.reason);
    }

    function render(now: number) {
      time += Math.max(0, now - previous);
      previous = now;
      draw(time);
      if (time >= timeline.length) recorder.stop();
      else frame = requestAnimationFrame(render);
    }

    function syncVisibility() {
      if (document.hidden && recorder.state === "recording") {
        cancelAnimationFrame(frame);
        recorder.pause();
      } else if (!document.hidden && recorder.state === "paused") {
        previous = performance.now();
        recorder.resume();
        frame = requestAnimationFrame(render);
      }
    }

    recorder.ondataavailable = ({ data }) => {
      if (data.size > 0) chunks.push(data);
    };
    recorder.onstop = () => {
      const type = recorder.mimeType || chunks[0]?.type;
      cleanup();
      if (chunks.length && type) resolve(new Blob(chunks, { type }));
      else reject(new Error("The video contains no frames."));
    };
    recorder.onerror = () => {
      cleanup();
      reject(new Error("Video recording failed."));
    };
    signal.addEventListener("abort", abort, { once: true });
    document.addEventListener("visibilitychange", syncVisibility);
    frame = requestAnimationFrame(render);
  });
}
