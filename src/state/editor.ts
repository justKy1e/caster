import { sceneHash, type SceneState } from "./scene";

// The live scene is mutable during a gesture. Only the two endpoints go
// into history, even when the pointer sends hundreds of samples.
export function createEditor(scene: SceneState, refresh: () => void) {
  const undo: SceneState[] = [],
    redo: SceneState[] = [];
  let before: SceneState | undefined;
  function begin() {
    before ??= structuredClone(scene);
  }
  function commit() {
    if (!before) return;
    const previous = before;
    before = undefined;
    if (sceneHash(previous) !== sceneHash(scene)) {
      undo.push(previous);
      if (undo.length > 150) undo.shift();
      redo.length = 0;
    }
    refresh();
  }
  function cancel() {
    if (!before) return;
    Object.assign(scene, before);
    before = undefined;
    refresh();
  }
  function step(from: SceneState[], to: SceneState[]) {
    commit();
    const next = from.pop();
    if (!next) return;
    to.push(structuredClone(scene));
    Object.assign(scene, next);
    refresh();
  }
  return {
    scene,
    begin,
    commit,
    cancel,
    change(edit: () => void) {
      begin();
      edit();
      commit();
    },
    get canUndo() {
      return undo.length > 0;
    },
    get canRedo() {
      return redo.length > 0;
    },
    undo: () => step(undo, redo),
    redo: () => step(redo, undo),
  };
}
export type Editor = ReturnType<typeof createEditor>;
