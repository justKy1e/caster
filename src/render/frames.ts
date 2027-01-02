// Render on demand. Stats mode continuously draws actual frames so that an
// idle full-resolution view can be measured separately from interaction.
export function createFrames(
  draw: (moving: boolean) => void | false,
  stats?: (ms?: number) => void,
) {
  let moving = false;
  let idleTimer = 0;
  let pending = false;
  let enabled = false;
  let start = 0;
  let count = 0;

  function request() {
    if (!pending && enabled) {
      pending = true;
      requestAnimationFrame(frame);
    }
  }
  function frame() {
    pending = false;
    // During a head change or compilation the last image remains on screen.
    // Resume with refresh() when ready and count only actual draws.
    if (draw(moving) === false) return;
    if (!stats) return;
    const now = performance.now();
    if (!start) {
      start = now;
      stats();
    } else count++;
    const elapsed = now - start;
    if (elapsed >= 500 && count) {
      stats(elapsed / count);
      start = now;
      count = 0;
    }
    request();
  }
  function reset() {
    start = count = 0;
  }
  document.addEventListener("visibilitychange", reset);
  return {
    refresh() {
      enabled = true;
      reset();
      request();
    },
    interact() {
      if (!moving) reset();
      moving = true;
      request();
      clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => {
        moving = false;
        reset();
        request();
      }, 150);
    },
  };
}
