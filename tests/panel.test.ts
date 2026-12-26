import { test, expect } from "vitest";
import { isPanelShortcut } from "../src/ui/panel";
const key = {
  key: "h",
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  repeat: false,
};
test.each(["h", "H"])("accepts %s", (value) =>
  expect(isPanelShortcut({ ...key, key: value })).toBe(true),
);
test.each(["ctrlKey", "altKey", "metaKey", "repeat"])("ignores %s", (flag) =>
  expect(isPanelShortcut({ ...key, [flag]: true })).toBe(false),
);
test("leaves other keys alone", () =>
  expect(isPanelShortcut({ ...key, key: "f" })).toBe(false));
