import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createFrames } from "../src/render/frames";

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("document", new EventTarget());
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) =>
    setTimeout(() => fn(performance.now()), 10),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test("coalesces input and sharpens only after 150 ms from the last move", () => {
  const draw = vi.fn();
  const frames = createFrames(draw);
  frames.refresh();
  vi.advanceTimersByTime(10);
  frames.interact();
  frames.interact();
  vi.advanceTimersByTime(120);
  frames.interact();
  vi.advanceTimersByTime(149);
  expect(draw.mock.calls).toEqual([[false], [true], [true]]);
  vi.advanceTimersByTime(11);
  expect(draw.mock.calls).toEqual([[false], [true], [true], [false]]);
  expect(vi.getTimerCount()).toBe(0);
});

test("stats use drawn frame intervals and restart when quality changes", () => {
  const draw = vi.fn(),
    sample = vi.fn();
  const frames = createFrames(draw, sample);
  frames.refresh();
  vi.advanceTimersByTime(510);
  expect(draw).toHaveBeenCalledTimes(51);
  expect(sample).toHaveBeenLastCalledWith(10);
  frames.interact();
  vi.advanceTimersByTime(10);
  expect(sample).toHaveBeenLastCalledWith();
  expect(draw).toHaveBeenLastCalledWith(true);
});

test("frames held during a compile do not inflate the stats", () => {
  const draw = vi.fn().mockReturnValueOnce(false),
    stats = vi.fn();
  const frames = createFrames(draw, stats);
  frames.refresh();
  vi.advanceTimersByTime(1000);
  expect(stats).not.toHaveBeenCalled();
  expect(draw).toHaveBeenCalledTimes(1);
  frames.refresh();
  vi.advanceTimersByTime(510);
  expect(stats).toHaveBeenLastCalledWith(10);
});
