import { stat } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import type { RecordedMove } from "../src/game/types";

const board = (page: Page) => page.getByRole("group", { name: "Hracia plocha" });
const preview = (page: Page) => board(page).locator(".board-preview");
const snapped = (page: Page) => board(page).locator(".board-snapped");
const status = (page: Page) => page.getByText("Úloha je vyriešená.", { exact: true });

async function openPuzzle(page: Page, puzzleId = "logic-1", remaining: string[] = []) {
  await page.addInitScript(({ id, remaining }) => {
    const key = "spickipuzzles.progress";
    const category = id.split("-")[0];
    if (localStorage.getItem(key) === null) {
      localStorage.setItem(key, JSON.stringify({
        version: 1,
        category,
        progress: { [category]: { puzzleId: id, remaining, history: [] } },
      }));
    }
  }, { id: puzzleId, remaining });
  await page.goto("/");
  await expect(board(page)).toBeVisible();
}

async function screenPoint(page: Page, x: number, y: number) {
  return board(page).evaluate((element, { x, y }) => {
    const matrix = (element as SVGSVGElement).getScreenCTM();
    if (!matrix) throw new Error("The board is not visible.");
    const point = new DOMPoint(x, y).matrixTransform(matrix);
    return { x: point.x, y: point.y };
  }, { x, y });
}

async function movePointer(page: Page, x: number, y: number) {
  const point = await screenPoint(page, x, y);
  await page.mouse.move(point.x, point.y);
}

async function pickUp(page: Page, x: number, y: number) {
  await movePointer(page, x, y);
  await page.mouse.down();
  await expect(preview(page)).toHaveCount(1);
}

async function recordedHistory(page: Page): Promise<RecordedMove[]> {
  return page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem("spickipuzzles.progress") ?? "{}");
    return saved.progress[saved.category].history;
  });
}

async function history(page: Page) {
  return (await recordedHistory(page)).map(({ from, to }) => ({ from, to }));
}

async function expectMoves(page: Page, count: number) {
  await expect(page.getByText(`Prijaté ťahy: ${count}`, { exact: true })).toBeVisible();
}

async function solvePlus(page: Page) {
  await pickUp(page, 70, 63);
  await page.keyboard.press("Shift");
  await movePointer(page, 50, 50);
  await page.mouse.up();
  await expect(status(page)).toBeVisible();
}

test("the Slovak guide explains each input method and offers printing", async ({ page }) => {
  await page.addInitScript(() => {
    window.print = () => { document.documentElement.dataset.printRequested = "true"; };
  });
  await openPuzzle(page);
  const toggle = page.getByRole("button", { name: "Návod", exact: true });
  const guide = page.getByRole("region", { name: "Návod na hru Zápalkové hlavolamy" });

  await expect(page.locator(".header-actions").getByRole("button", { name: "Zapnúť gestá" })).toBeVisible();
  await expect(page.locator(".board-card select")).toHaveCount(0);
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(guide).toBeHidden();
  await expect(page.getByText(/^Potiahni zápalku na vyznačené miesto\./)).toHaveCount(0);
  await toggle.focus();
  await page.keyboard.press("Enter");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(guide.getByRole("heading", { name: "Myš", exact: true })).toBeVisible();
  await expect(guide.getByRole("heading", { name: "Klávesnica" })).toBeVisible();
  await expect(guide.getByText(/každé stlačenie klávesu Shift zápalku o 90°/)).toBeVisible();
  await expect(guide.getByRole("heading", { name: "Dotyková obrazovka a gestá" })).toBeVisible();
  await expect(guide.getByText(/Naklonenie telefónu doľava.*Dve krátke zatrasenia/)).toBeVisible();
  await guide.getByRole("button", { name: "Vytlačiť návod" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-print-requested", "true");
  await guide.getByRole("button", { name: "Zavrieť návod" }).click();
  await expect(guide).toBeHidden();
  await expect(toggle).toBeFocused();
});

test("printing shows the closed guide and hides the board, categories, and controls", async ({ page }) => {
  await openPuzzle(page);
  const guide = page.getByRole("region", { name: "Návod na hru Zápalkové hlavolamy" });
  const categories = page.getByRole("navigation", { name: "Kategórie úloh" });
  await expect(guide).toBeHidden();
  await expect(categories).toBeVisible();

  await page.emulateMedia({ media: "print" });
  await expect(guide).toBeVisible();
  await expect(board(page)).toBeHidden();
  await expect(categories).toBeHidden();
  await expect(page.getByText("Prijaté ťahy: 0", { exact: true })).toBeHidden();
  await expect(page.getByRole("button")).toHaveCount(0);

  await page.emulateMedia({ media: "screen" });
  await expect(guide).toBeHidden();
  await expect(board(page)).toBeVisible();
});

test("the categories, guide, and board fit desktop, tablet, and narrow phone layouts", async ({ page }) => {
  await openPuzzle(page, "roman-3");
  const categories = page.getByRole("navigation", { name: "Kategórie úloh" });
  const toggle = page.getByRole("button", { name: "Návod", exact: true });
  const guide = page.getByRole("region", { name: "Návod na hru Zápalkové hlavolamy" });
  const task = page.getByRole("heading", { name: "Oprav rovnosť s rímskymi číslami presunutím zápalky." });

  for (const viewport of [
    { width: 1440, height: 900 }, { width: 1280, height: 720 }, { width: 768, height: 1024 }, { width: 320, height: 640 },
  ]) {
    await page.setViewportSize(viewport);
    const boardBox = (await board(page).boundingBox())!;
    const taskBox = (await task.boundingBox())!;
    expect(boardBox.x).toBeGreaterThanOrEqual(0);
    expect(boardBox.x + boardBox.width).toBeLessThanOrEqual(viewport.width);
    expect(boardBox.y + boardBox.height).toBeLessThanOrEqual(viewport.height);
    if (viewport.width >= 1280) {
      expect(taskBox.x).toBeGreaterThan(boardBox.x + boardBox.width);
      expect(boardBox.width).toBeGreaterThan(viewport.width === 1440 ? 690 : 500);
    } else {
      expect(taskBox.y + taskBox.height).toBeLessThan(boardBox.y);
    }
    await expect(categories.getByRole("button")).toHaveCount(3);
    await toggle.click();
    await expect(guide).toBeVisible();
    expect(await page.evaluate(() => {
      const { scrollWidth, clientWidth } = document.documentElement;
      return scrollWidth - clientWidth;
    })).toBe(0);
    await toggle.click();
  }
});

test("switching categories keeps the board and match scale fixed on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openPuzzle(page, "roman-3");
  const field = board(page);
  const measure = () => field.evaluate(element => {
    const svg = element as SVGSVGElement;
    const { width, height } = svg.getBoundingClientRect();
    return { width, height, viewBox: svg.getAttribute("viewBox"), scale: svg.getScreenCTM()!.a };
  });
  const roman = await measure();
  expect(roman.width).toBeGreaterThan(roman.height);

  for (const name of ["Číselné rovnosti", "Logické úlohy"]) {
    const category = page.getByRole("button", { name });
    await category.click();
    await expect(category).toHaveAttribute("aria-pressed", "true");
    expect(await measure()).toEqual(roman);
  }
});

test("the preview follows the grab point, shows each free axis once, and rotates clockwise", async ({ page }) => {
  await openPuzzle(page);
  await board(page).evaluate(element => {
    element.addEventListener("pointerdown", event => {
      element.setAttribute("data-pointer-id", String((event as PointerEvent).pointerId));
    }, { once: true });
  });
  await pickUp(page, 73, 63);
  await board(page).evaluate(element => {
    const id = Number(element.getAttribute("data-pointer-id"));
    if (element.hasPointerCapture(id)) element.releasePointerCapture(id);
  });
  await movePointer(page, 43, 39);

  await expect.poll(() => preview(page).evaluate(element => {
    const translation = (element as SVGGElement).transform.baseVal.getItem(0).matrix;
    return [Math.round(translation.e), Math.round(translation.f)];
  })).toEqual([40, 39]);
  await expect(board(page).locator('g[transform="translate(70 63) rotate(0)"]')).toHaveCount(1);
  const guides = await board(page).locator('.board-slot[transform^="translate(50 50)"]').evaluateAll(elements =>
    elements.map(element => (element as SVGLineElement).transform.baseVal.getItem(1).angle).sort((a, b) => a - b));
  expect(guides).toEqual([45, 90, 135]);

  await page.keyboard.down("Shift");
  await expect(preview(page)).toHaveAttribute("transform", /rotate\(90\)$/);
  await page.keyboard.down("Shift");
  await expect(preview(page)).toHaveAttribute("transform", /rotate\(90\)$/);
  await page.keyboard.up("Shift");
  for (const angle of [180, 270, 0]) {
    await page.keyboard.press("Shift");
    await expect(preview(page)).toHaveAttribute("transform", new RegExp(`rotate\\(${angle}\\)$`));
  }
  await page.keyboard.press("ArrowLeft");
  await expect(preview(page)).toHaveAttribute("transform", /rotate\(315\)$/);
  await page.keyboard.press("ArrowRight");
  await expect(preview(page)).toHaveAttribute("transform", /rotate\(0\)$/);
  await page.mouse.up();
  expect(await history(page)).toEqual([]);
});

test("A, D, and Space rotate by 45 degrees and repeat while held", async ({ page }) => {
  await openPuzzle(page);
  await pickUp(page, 70, 63);
  await movePointer(page, 45, 39);

  const expectAngle = (angle: number) => expect(preview(page)).toHaveAttribute("transform", new RegExp(`rotate\\(${angle}\\)$`));
  await page.keyboard.press("d");
  await expectAngle(45);
  await page.keyboard.press("a");
  await expectAngle(0);

  await board(page).dispatchEvent("keydown", { key: "в", code: "KeyD" });
  await expectAngle(45);
  await board(page).dispatchEvent("keydown", { key: "ф", code: "KeyA" });
  await expectAngle(0);

  await page.keyboard.down("Space");
  await expectAngle(45);
  await page.keyboard.down("Space");
  await expectAngle(90);
  await page.keyboard.up("Space");
  for (const angle of [135, 180, 225, 270, 315, 0, 45, 90]) {
    await page.keyboard.press("Space");
    await expectAngle(angle);
  }

  await movePointer(page, 50, 50);
  await expect(snapped(page)).toHaveAttribute("transform", "translate(50 50) rotate(90)");
  await page.mouse.up();
  await expect(status(page)).toBeVisible();
  expect(await history(page)).toEqual([{ from: "spare", to: "target" }]);
});

test("rejected drops, Escape, and opening the solution discard the pending preview", async ({ page }) => {
  await openPuzzle(page);
  await pickUp(page, 70, 63);
  await movePointer(page, 50, 50);
  await expect(snapped(page)).toHaveCount(0);
  await page.mouse.up();

  await pickUp(page, 70, 63);
  await page.keyboard.press("Shift");
  await movePointer(page, 110, 50);
  await page.mouse.up();

  await pickUp(page, 70, 63);
  await page.keyboard.press("Shift");
  await movePointer(page, 50, 50);
  await expect(snapped(page)).toHaveCount(1);
  await page.keyboard.press("Escape");
  await page.mouse.up();

  await pickUp(page, 70, 63);
  await page.getByRole("button", { name: "Riešenie", exact: true }).evaluate(button => (button as HTMLButtonElement).click());
  await expect(page.getByText("Ukážka riešenia")).toBeVisible();
  await expect(preview(page)).toHaveCount(0);
  await page.mouse.up();
  await page.getByRole("button", { name: "Zavrieť" }).click();

  await expect(board(page).locator('g[transform="translate(70 63) rotate(0)"]')).toHaveCount(1);
  await expectMoves(page, 0);
  expect(await history(page)).toEqual([]);
});

test("an accepted transfer locks input until arrival and persists the chosen head direction", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-11T12:00:00Z") });
  await openPuzzle(page);
  await page.clock.pauseAt(new Date("2026-12-11T12:01:00Z"));

  const originalHead = board(page).locator('g[transform="translate(70 63) rotate(0)"] path');
  const headPath = await originalHead.getAttribute("d");
  expect(headPath).toBeTruthy();
  await expect(board(page).locator('g[transform="translate(50 50) rotate(0)"] path')).not.toHaveAttribute("d", headPath!);
  await pickUp(page, 70, 63);
  await expect(preview(page).locator("path")).toHaveAttribute("d", headPath!);
  for (let turn = 0; turn < 3; turn++) await page.keyboard.press("Shift");
  await movePointer(page, 50, 50);
  await expect(snapped(page)).toHaveAttribute("transform", "translate(50 50) rotate(270)");
  await page.mouse.up();

  const category = page.getByRole("button", { name: "Číselné rovnosti" });
  await expect(category).toBeDisabled();
  await expect(preview(page)).toHaveCount(0);
  await page.clock.runFor(64);
  expect(await history(page)).toEqual([]);
  await expect(category).toBeDisabled();

  await page.clock.runFor(240);
  await expect(status(page)).toBeVisible();
  await expect(category).toBeEnabled();
  await expectMoves(page, 1);
  expect(await history(page)).toEqual([{ from: "spare", to: "target:reverse" }]);
  await expect(board(page).locator('g[transform^="translate(50 50)"]')).toHaveCount(2);

  await page.clock.resume();
  await page.reload();
  await expectMoves(page, 1);
  await expect(status(page)).toBeVisible();
  await expect(board(page).locator('g[transform="translate(50 50) rotate(270)"] path')).toHaveAttribute("d", headPath!);
});

test("the X made in two moves near the lower match survives reload", async ({ page }) => {
  await openPuzzle(page, "logic-2");
  await pickUp(page, 70, 63);
  await page.keyboard.press("ArrowRight");
  await expect(snapped(page)).toHaveAttribute("transform", "translate(70 63) rotate(45)");
  await page.mouse.up();
  await expectMoves(page, 1);
  await expect(status(page)).toHaveCount(0);

  await pickUp(page, 50, 50);
  await page.keyboard.press("Shift");
  await movePointer(page, 70, 63);
  await page.mouse.up();
  await expect(status(page)).toBeVisible();
  await expectMoves(page, 2);
  await expect(board(page).locator('g[transform^="translate(70 63)"]')).toHaveCount(2);
  await page.reload();
  await expect(status(page)).toBeVisible();
  await expectMoves(page, 2);
});

test("switching categories resets an unfinished attempt but reloading its page preserves it", async ({ page }) => {
  await openPuzzle(page);
  await pickUp(page, 70, 63);
  await page.keyboard.press("ArrowRight");
  await page.mouse.up();
  await expectMoves(page, 1);
  await expect(status(page)).toHaveCount(0);

  await page.reload();
  await expectMoves(page, 1);
  await page.getByRole("button", { name: "Logické úlohy" }).click();
  await expectMoves(page, 1);
  await page.getByRole("button", { name: "Rímske čísla" }).click();
  await page.getByRole("button", { name: "Logické úlohy" }).click();
  await expect(page.getByRole("heading", { name: "Vytvor zo zápaliek znak plus." })).toBeVisible();
  await expectMoves(page, 0);
  await expect(board(page).locator('g[transform="translate(70 63) rotate(0)"]')).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Pozrieť video" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Ďalšia úloha" })).toBeDisabled();
});

test("a completed puzzle can be revisited, reset, skipped and solved again", async ({ page }) => {
  await openPuzzle(page, "logic-1", ["logic-2", "logic-3"]);
  const previous = page.getByRole("button", { name: "Späť", exact: true });
  const next = page.getByRole("button", { name: "Ďalšia úloha" });
  const watch = page.getByRole("button", { name: "Pozrieť video" });

  await expect(previous).toBeDisabled();
  await expect(next).toBeDisabled();
  await solvePlus(page);
  await expect(next).toBeEnabled();
  const solvedRecording = await recordedHistory(page);
  await next.click();
  await expect(page.getByRole("heading", { name: "Vytvor zo zápaliek znak X." })).toBeVisible();
  await expect(next).toBeDisabled();
  await expect(watch).toHaveCount(0);

  await previous.click();
  await expect(status(page)).toBeVisible();
  await expectMoves(page, 1);
  await expect(watch).toBeEnabled();
  expect(await recordedHistory(page)).toEqual(solvedRecording);
  await page.getByRole("button", { name: "Obnoviť úlohu" }).click();
  await expectMoves(page, 0);
  await expect(status(page)).toHaveCount(0);
  await expect(next).toBeEnabled();
  await expect(watch).toHaveCount(0);
  await page.reload();
  await expect(next).toBeEnabled();
  await next.click();
  await expect(page.getByRole("heading", { name: "Vytvor zo zápaliek znak X." })).toBeVisible();
  await expect(next).toBeDisabled();

  await previous.click();
  await expectMoves(page, 0);
  await solvePlus(page);
  await expect(next).toBeEnabled();
});

test("the hint and solution controls are disabled after solving and work again after reset", async ({ page }) => {
  await openPuzzle(page);
  const hint = page.getByRole("button", { name: "Nápoveda", exact: true });
  const solution = page.getByRole("button", { name: "Riešenie", exact: true });
  const watch = page.getByRole("button", { name: "Pozrieť video" });
  const close = page.getByRole("button", { name: "Zavrieť", exact: true });
  const hintText = page.getByText("Prekríž vodorovnú a zvislú zápalku tak, aby mali spoločný stred.");
  const solutionPreview = page.getByText("Ukážka riešenia");

  await expect(hint).toBeEnabled();
  await expect(solution).toBeEnabled();
  await pickUp(page, 70, 63);
  await page.keyboard.press("ArrowRight");
  await page.mouse.up();
  await expectMoves(page, 1);
  const partialRecording = await recordedHistory(page);

  await hint.click();
  await expect(hintText).toBeVisible();
  await expect(watch).toBeEnabled();
  await solution.click();
  await expect(solutionPreview).toBeVisible();
  await expect(watch).toBeDisabled();
  await expect(page.getByRole("dialog", { name: "Video pokusu" })).toBeHidden();
  await close.click();
  await expect(watch).toBeEnabled();
  await expect(board(page).locator('g[transform="translate(70 63) rotate(45)"]')).toHaveCount(1);
  expect(await recordedHistory(page)).toEqual(partialRecording);

  await pickUp(page, 70, 63);
  await page.keyboard.press("d");
  await movePointer(page, 50, 50);
  await page.mouse.up();
  await expect(status(page)).toBeVisible();
  await expect(watch).toBeEnabled();
  await expect(hint).toBeDisabled();
  await expect(solution).toBeDisabled();
  await page.reload();
  await expect(status(page)).toBeVisible();
  await expect(hint).toBeDisabled();
  await expect(solution).toBeDisabled();

  await page.getByRole("button", { name: "Obnoviť úlohu" }).click();
  await expect(status(page)).toHaveCount(0);
  await expect(watch).toHaveCount(0);
  await hint.click();
  await expect(hintText).toBeVisible();
  await solution.click();
  await expect(solutionPreview).toBeVisible();
  expect(await recordedHistory(page)).toEqual([]);
});

test("an attempt video includes moves before reload and can be played and downloaded", async ({ page }) => {
  await openPuzzle(page, "logic-2");
  const watch = page.getByRole("button", { name: "Pozrieť video" });
  await expect(watch).toHaveCount(0);

  await pickUp(page, 70, 63);
  await page.keyboard.press("ArrowRight");
  await page.mouse.up();
  await expectMoves(page, 1);
  const [firstMove] = await recordedHistory(page);
  expect(firstMove.drag?.[0]).toEqual([0, 70, 63, 0]);
  expect(firstMove.drag?.at(-1)?.slice(1)).toEqual([70, 63, 45]);
  await expect(watch).toBeEnabled();
  await page.reload();
  await expectMoves(page, 1);
  expect(await recordedHistory(page)).toEqual([firstMove]);

  await pickUp(page, 50, 50);
  await movePointer(page, 58, 55);
  await page.keyboard.press("Shift");
  await movePointer(page, 70, 63);
  await page.mouse.up();
  await expect(status(page)).toBeVisible();
  expect((await recordedHistory(page))[1].drag?.some(sample => sample[1] === 58 && sample[3] === 135)).toBe(true);

  await watch.click();
  const dialog = page.getByRole("dialog", { name: "Video pokusu" });
  await expect(dialog.getByText("Pripravuje sa video…")).toBeVisible();
  await dialog.getByRole("button", { name: "Zavrieť video" }).click();
  await expect(dialog).toBeHidden();
  await watch.click();

  const video = dialog.locator("video");
  await expect(video).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => video.evaluate(element => (element as HTMLVideoElement).videoWidth)).toBe(640);
  await video.evaluate(async element => {
    const player = element as HTMLVideoElement;
    player.muted = true;
    await player.play();
  });
  await expect.poll(() => video.evaluate(element => (element as HTMLVideoElement).currentTime)).toBeGreaterThan(0.25);

  const downloadLink = dialog.getByRole("link", { name: "Stiahnuť video" });
  const videoUrl = await downloadLink.evaluate(element => (element as HTMLAnchorElement).href);
  const pendingDownload = page.waitForEvent("download");
  await downloadLink.click();
  const download = await pendingDownload;
  expect(download.suggestedFilename()).toMatch(/^spickipuzzles-logic-2\.(mp4|webm)$/);
  const path = await download.path();
  expect((await stat(path)).size).toBeGreaterThan(1000);

  await expect.poll(() => video.evaluate(element => (element as HTMLVideoElement).ended)).toBe(true);
  const view = await board(page).evaluate(element => {
    const { x, y, width, height } = (element as SVGSVGElement).viewBox.baseVal;
    return { x, y, width, height };
  });
  const { upper, lower, paper } = await video.evaluate((element, view) => {
    const player = element as HTMLVideoElement;
    const canvas = document.createElement("canvas");
    canvas.width = player.videoWidth;
    canvas.height = player.videoHeight;
    const context = canvas.getContext("2d")!;
    context.drawImage(player, 0, 0);
    const greenAt = (x: number, y: number) => context.getImageData(x, y, 1, 1).data[1];
    const greenAtSlot = (x: number, y: number) => greenAt(
      (x - view.x) * canvas.width / view.width, (y - view.y) * canvas.height / view.height);
    return {
      upper: greenAtSlot(50, 50),
      lower: greenAtSlot(70, 63),
      paper: [0.125, 0.375, 0.625, 0.875].flatMap(fraction => [
        greenAt(fraction * canvas.width, canvas.height / 8),
        greenAt(canvas.width / 8, fraction * canvas.height),
      ]),
    };
  }, view);
  expect(upper - lower).toBeGreaterThan(50);
  expect(Math.min(...paper)).toBeGreaterThan(200);
  expect(Math.max(...paper) - Math.min(...paper)).toBeLessThan(8);

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect.poll(() => page.evaluate(async url => {
    try { return (await fetch(url)).ok; } catch { return false; }
  }, videoUrl)).toBe(false);
  await page.getByRole("button", { name: "Ďalšia úloha" }).click();
  await expectMoves(page, 0);
  await expect(watch).toHaveCount(0);
});

test("video export falls back to WebM when MP4 recording is unavailable", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.addInitScript(() => {
    const supported = MediaRecorder.isTypeSupported.bind(MediaRecorder);
    MediaRecorder.isTypeSupported = type => !type.startsWith("video/mp4") && supported(type);
  });
  await openPuzzle(page);
  await solvePlus(page);
  await expect(status(page)).toBeVisible();
  await page.getByRole("button", { name: "Pozrieť video" }).click();

  const video = page.getByRole("dialog", { name: "Video pokusu" }).locator("video");
  await expect(video).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => video.evaluate(element => (element as HTMLVideoElement).videoWidth)).toBe(640);
  const download = page.getByRole("link", { name: "Stiahnuť video" });
  await expect(download).toHaveAttribute("download", "spickipuzzles-logic-1.webm");
  await expect(download).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("button", { name: "Zavrieť video" })).toBeInViewport({ ratio: 1 });
});

for (const failure of ["empty", "undecodable"]) {
  test(`video export retries an ${failure} first recording`, async ({ page }) => {
    await page.addInitScript(failure => {
      const start = MediaRecorder.prototype.start;
      MediaRecorder.prototype.start = function (...args) {
        MediaRecorder.prototype.start = start;
        this.addEventListener("dataavailable", event => {
          event.stopImmediatePropagation();
          const data = new Blob(failure === "empty" ? [] : ["invalid video"], { type: this.mimeType });
          this.ondataavailable?.(new BlobEvent("dataavailable", { data }));
        });
        start.apply(this, args);
      };
    }, failure);
    await openPuzzle(page);
    await solvePlus(page);
    const saved = await recordedHistory(page);
    await page.locator(".watch-video").click();
    await expect(page.locator("dialog video")).toHaveJSProperty("videoWidth", 640, { timeout: 15000 });
    await expect(page.locator(".download-video")).toHaveAttribute("download", "spickipuzzles-logic-1.webm");
    expect(await recordedHistory(page)).toEqual(saved);
  });
}

test("video failure shows an error without changing the solved attempt or blocking navigation", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(globalThis, "MediaRecorder", { value: undefined }));
  await openPuzzle(page, "logic-1", ["logic-2"]);
  await solvePlus(page);
  await expect(status(page)).toBeVisible();
  const saved = await recordedHistory(page);
  await page.getByRole("button", { name: "Pozrieť video" }).click();

  const dialog = page.getByRole("dialog", { name: "Video pokusu" });
  await expect(dialog.getByRole("alert")).toHaveText("V tomto prehliadači sa video nepodarilo vytvoriť.");
  await expect(dialog.locator("video")).toHaveCount(0);
  await expect(dialog.getByRole("link", { name: "Stiahnuť video" })).toHaveCount(0);
  await dialog.getByRole("button", { name: "Zavrieť video" }).click();
  await expect(dialog).toBeHidden();
  expect(await recordedHistory(page)).toEqual(saved);
  await page.getByRole("button", { name: "Ďalšia úloha" }).click();
  await expect(page.getByRole("heading", { name: "Vytvor zo zápaliek znak X." })).toBeVisible();
});

test("the added seven-segment guide is available for a numeric move", async ({ page }) => {
  await openPuzzle(page, "numeric-1");
  await pickUp(page, 19, 45);
  await expect(board(page).locator('.board-slot[transform="translate(9 55) rotate(90)"]')).toHaveCount(1);
  await movePointer(page, 9, 55);
  await expect(snapped(page)).toHaveAttribute("transform", "translate(9 55) rotate(90)");
  await page.mouse.up();
  await expectMoves(page, 1);
  expect(await history(page)).toEqual([{ from: "0b", to: "0e" }]);
});

test("a Roman glyph guide can overlap the occupied vertical axis", async ({ page }) => {
  await openPuzzle(page, "roman-3");
  await pickUp(page, 19.5, 50);
  await expect(board(page).locator('.board-slot[transform="translate(2.5 50) rotate(0)"]')).toHaveCount(1);
  await page.keyboard.press("Shift");
  await movePointer(page, 2.5, 50);
  await expect(snapped(page)).toHaveAttribute("transform", "translate(2.5 50) rotate(180)");
  await page.mouse.up();
  await expectMoves(page, 1);
  expect(await history(page)).toEqual([{ from: "0-2-i", to: "0-0-bar:reverse" }]);
  await expect(board(page).locator('g[transform^="translate(2.5 50)"]')).toHaveCount(2);
});

test("the board omits the occupied axis and places a reversed match with reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openPuzzle(page);
  await pickUp(page, 70, 63);
  await expect(board(page).locator('.board-slot[transform="translate(50 50) rotate(0)"]')).toHaveCount(0);
  await expect(board(page).locator('.board-slot[transform="translate(50 50) rotate(90)"]')).toHaveCount(1);
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await movePointer(page, 50, 50);
  await expect(snapped(page)).toHaveAttribute("transform", "translate(50 50) rotate(270)");
  await page.mouse.up();
  await expect(status(page)).toBeVisible();
  expect(await history(page)).toEqual([{ from: "spare", to: "target:reverse" }]);
});

test.describe("touch board", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test("the whole board fits on landscape phones", async ({ page }) => {
    await openPuzzle(page, "roman-3");
    for (const [width, height] of [[568, 320], [667, 375], [740, 360], [844, 390], [915, 412], [932, 430]]) {
      await page.setViewportSize({ width, height });
      await expect(board(page)).toBeInViewport({ ratio: 1 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  });

  test("a cancelled touch keeps the layout and the rotation buttons support placement", async ({ page }) => {
    await openPuzzle(page);
    const cdp = await page.context().newCDPSession(page);
    const source = await screenPoint(page, 70, 63);
    const center = await screenPoint(page, 50, 50);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [source] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [center] });
    await expect(preview(page)).toHaveCount(1);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
    await expect(preview(page)).toHaveCount(0);
    await expectMoves(page, 0);

    await page.touchscreen.tap(source.x, source.y);
    const rotate = page.getByRole("button", { name: "Otočiť doprava" });
    await rotate.tap();
    await rotate.tap();
    await expect(preview(page)).toHaveAttribute("transform", "translate(70 63) rotate(90)");
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [await screenPoint(page, 70, 63)] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [await screenPoint(page, 50, 50)] });
    await expect(snapped(page)).toHaveAttribute("transform", "translate(50 50) rotate(90)");
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect(status(page)).toBeVisible();
    await expectMoves(page, 1);
    const [move] = await recordedHistory(page);
    expect(move.drag?.map(sample => sample[3])).toEqual(expect.arrayContaining([0, 45, 90]));
  });
});
