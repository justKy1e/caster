export function isPanelShortcut(
  event: Pick<
    KeyboardEvent,
    "key" | "altKey" | "ctrlKey" | "metaKey" | "repeat"
  >,
) {
  return (
    event.key.toLowerCase() === "h" &&
    !event.altKey &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.repeat
  );
}
