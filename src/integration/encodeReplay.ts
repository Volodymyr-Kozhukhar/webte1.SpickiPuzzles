import { boardStyle, boardView, matchHalfLength, matchStyle } from "./boardGeometry.ts";
import type { MatchPose } from "./boardGeometry.ts";
import { frameAt } from "./replayTimeline.ts";
import type { ReplayFrame, ReplayTimeline } from "./replayTimeline.ts";
import { matchAppearance } from "./matchAppearance.ts";

const videoWidth = 640;
const frameRate = 30;

function drawMatchStroke(context: CanvasRenderingContext2D, { from, to, y, width, color }: typeof matchStyle.gleam) {
  context.strokeStyle = color;
  context.lineWidth = width;
  context.beginPath();
  context.moveTo(from, y);
  context.lineTo(to, y);
  context.stroke();
}

function drawMatch(context: CanvasRenderingContext2D, pose: MatchPose, origin: string, opacity = 1) {
  const { shaft, head, gleam } = matchStyle;
  const { start, curves, fill, wood, specks } = matchAppearance(origin);
  context.save();
  context.globalAlpha = opacity;
  context.translate(pose.x, pose.y);
  context.rotate(pose.angle * Math.PI / 180);
  context.lineCap = "round";
  for (const stroke of shaft) drawMatchStroke(context, stroke);
  for (const stroke of wood) drawMatchStroke(context, stroke);
  context.fillStyle = fill;
  context.strokeStyle = head.outline;
  context.lineWidth = head.outlineWidth;
  context.beginPath();
  context.moveTo(...start);
  for (const [control, end] of curves) context.quadraticCurveTo(...control, ...end);
  context.closePath();
  context.fill();
  context.stroke();
  drawMatchStroke(context, gleam);
  for (const stroke of specks) drawMatchStroke(context, stroke);
  context.restore();
}

function drawFrame(context: CanvasRenderingContext2D, frame: ReplayFrame) {
  const { x, y, width, height } = boardView;
  context.fillStyle = boardStyle.background;
  context.fillRect(x, y, width, height);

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

  for (const slot of frame.matches) drawMatch(context, slot, slot.origin, slot.id === frame.picked ? 0.65 : 1);
  if (frame.preview && frame.movingOrigin) drawMatch(context, frame.preview, frame.movingOrigin, 0.55);
  if (frame.moving && frame.movingOrigin) drawMatch(context, frame.moving, frame.movingOrigin);
}

const formats = ["video/mp4", "video/webm;codecs=vp8", "video/webm", ""];

function startRecorder(stream: MediaStream, candidates: readonly string[]): MediaRecorder {
  for (const mimeType of candidates) {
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

export async function encodeReplay(timeline: ReplayTimeline, signal: AbortSignal, candidates = formats): Promise<Blob> {
  signal.throwIfAborted();
  const canvas = document.createElement("canvas");
  canvas.width = videoWidth;
  canvas.height = Math.ceil(videoWidth * boardView.height / boardView.width / 2) * 2;
  const context = canvas.getContext("2d", { alpha: false });
  if (!context || !canvas.captureStream || typeof MediaRecorder !== "function") {
    throw new Error("Video recording is unavailable.");
  }

  context.scale(canvas.width / boardView.width, canvas.height / boardView.height);
  context.translate(-boardView.x, -boardView.y);
  const draw = (time: number) => drawFrame(context, frameAt(timeline, time));
  draw(0);
  const stream = canvas.captureStream(frameRate);
  const stopTracks = () => stream.getTracks().forEach(track => track.stop());
  let recorder: MediaRecorder;
  try {
    recorder = startRecorder(stream, candidates);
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

// Some browsers report support but produce a file without a decodable frame.
function checkFirstFrame(file: Blob, signal: AbortSignal): Promise<void> {
  signal.throwIfAborted();
  const video = document.createElement("video");
  const url = URL.createObjectURL(file);
  return new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(finish, 4000);
    function finish() {
      const decoded = video.readyState >= video.HAVE_CURRENT_DATA && video.videoWidth > 0;
      clearTimeout(timer);
      signal.removeEventListener("abort", finish);
      video.onloadeddata = video.onerror = null;
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(url);
      if (signal.aborted) reject(signal.reason);
      else if (decoded) resolve();
      else reject(new Error("Cannot decode the recorded video."));
    }
    signal.addEventListener("abort", finish, { once: true });
    video.onloadeddata = video.onerror = finish;
    video.preload = "auto";
    video.src = url;
  });
}

export async function playableReplay(timeline: ReplayTimeline, signal: AbortSignal): Promise<Blob> {
  async function record(candidates: string[]) {
    const file = await encodeReplay(timeline, signal, candidates);
    await checkFirstFrame(file, signal);
    return file;
  }

  try {
    return await record(formats);
  } catch (error) {
    signal.throwIfAborted();
    if (typeof MediaRecorder !== "function") throw error;
    return record(["video/webm;codecs=vp8", "video/webm", ""]);
  }
}
