export function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  style = "",
  text = "",
) {
  const el = document.createElement(tag);
  if (style) el.className = style;
  if (text) el.textContent = text;
  return el;
}

export function button(label: string, path: string, click: () => void) {
  const b = element("button");
  b.setAttribute("aria-label", label);
  b.title = label;
  b.innerHTML = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="${path}"/></svg>`;
  b.addEventListener("click", click);
  return b;
}

export function menu(
  parent: HTMLElement,
  label: string,
  options: Record<string, string>,
  value: string,
  choose: (key: string) => void,
) {
  const field = element("label", "field", label);
  const select = element("select");
  select.setAttribute("aria-label", label);
  for (const [key, name] of Object.entries(options))
    select.add(new Option(name, key));
  select.value = value;
  select.addEventListener("change", () => {
    choose(select.value);
    select.blur();
  });
  field.append(select);
  parent.append(field);
  return select;
}

type Range = {
  min: number;
  max: number;
  unit: string;
  initial: number;
  step?: number;
  input: (n: number) => void;
  finish: () => void;
};

// A committed value can rebuild neighbouring controls and replace the rail
// before the browser dispatches dblclick. Remember the last short tap across
// this rebuild as well as handling ordinary double-clicks on labels/values.
let tap: { time: number; x: number; y: number; label: string } | undefined;

// Keep the original range and numeric input alive throughout the gesture.
// The presentation is rounded independently of the stored scene value.
export function slider(
  parent: HTMLElement,
  label: string,
  current: number,
  options: Range,
) {
  const { min, max, unit, initial, step = 0.1, input, finish } = options;
  const field = element("div", "slider");
  const rail = element("div", "rail");
  const range = element("input");
  range.type = "range";
  range.setAttribute("aria-label", label);
  const box = element("div", "value");
  const number = element("input");
  number.type = "number";
  number.inputMode = "decimal";
  number.setAttribute("aria-label", label + " value");
  for (const el of [range, number]) {
    el.min = String(min);
    el.max = String(max);
    el.step = "any";
  }
  box.append(number, element("span", "", unit));
  rail.append(range);
  field.append(element("span", "", label), rail, box);
  parent.append(field);
  function display(value: number) {
    current = value;
    number.value = range.value = String(Number(value.toFixed(2)));
    range.setAttribute("aria-valuetext", number.value + " " + unit);
    rail.style.setProperty(
      "--position",
      (100 * (value - min)) / (max - min || 1) + "%",
    );
  }
  display(current);
  function apply(n: number) {
    const value = Math.min(max, Math.max(min, Number(n.toFixed(4))));
    if (value !== current) {
      display(value);
      input(value);
    }
  }
  let drag: { start: number; x: number } | undefined;
  function move(e: PointerEvent) {
    if (!drag) return;
    const { left, width } = range.getBoundingClientRect();
    const perPixel = (max - min) / (width - 12);
    const n = e.shiftKey
      ? drag.start + ((e.clientX - drag.x) * perPixel) / 10
      : min + (e.clientX - left - 6) * perPixel;
    const tick = e.shiftKey ? step / 10 : step;
    apply(Math.round(n / tick) * tick);
  }
  range.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    if (
      tap &&
      tap.label === label &&
      e.timeStamp - tap.time < 400 &&
      Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 5
    ) {
      tap = undefined;
      apply(initial);
      finish();
      return;
    }
    tap = undefined;
    range.setPointerCapture(e.pointerId);
    drag = { start: current, x: e.clientX };
    if (!e.shiftKey) move(e);
  });
  range.addEventListener("pointermove", move);
  range.addEventListener("pointerup", (e) => {
    if (drag && Math.abs(drag.x - e.clientX) < 3)
      tap = { label, x: e.clientX, y: e.clientY, time: e.timeStamp };
  });
  range.addEventListener("lostpointercapture", () => {
    if (!drag) return;
    drag = undefined;
    finish();
  });
  range.addEventListener("input", () => apply(range.valueAsNumber));
  range.addEventListener("change", () => {
    if (!drag) finish();
  });
  range.addEventListener("keydown", (e) => {
    if (!["ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown"].includes(e.key))
      return;
    e.preventDefault();
    const sign = ["ArrowRight", "ArrowUp"].includes(e.key) ? 1 : -1;
    apply(current + sign * step * (e.shiftKey ? 0.1 : 1));
  });
  range.addEventListener("keyup", (e) => {
    if (e.key.startsWith("Arrow")) {
      const parent = field.closest("section");
      finish();
      const next = Array.from(
        parent?.querySelectorAll<HTMLInputElement>("input[type=range]") ?? [],
      ).find((r) => r.getAttribute("aria-label") === label);
      next?.focus({ preventScroll: true });
    }
  });
  number.addEventListener("keydown", (e) => {
    if (e.key === "Enter") number.blur();
    if (e.key === "Escape") {
      display(current);
      number.blur();
    }
  });
  number.addEventListener("focus", () => number.select());
  number.addEventListener("change", () => {
    if (Number.isFinite(number.valueAsNumber)) apply(number.valueAsNumber);
    display(current);
    finish();
  });
  field.addEventListener("dblclick", (e) => {
    e.preventDefault();
    apply(initial);
    finish();
  });
  return display;
}
