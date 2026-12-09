// Tests for the notes box and summary checkbox helpers (src/components/meetings/editing.ts)
import assert from "node:assert/strict";
import { test } from "node:test";
import { continueList, indent, toggleLinePrefix, toggleTask, wrap } from "../src/components/meetings/editing.ts";

const at = (text) => text.indexOf("|"); // "|" marks the cursor in these examples
const strip = (text) => text.replace("|", "");

test("Enter continues a bullet, a numbered item and a to-do", () => {
  for (const [before, after] of [
    ["- milk|", "- milk\n- |"],
    ["  * nested|", "  * nested\n  * |"],
    ["3. third|", "3. third\n4. |"],
    ["- [x] done|", "- [x] done\n- [ ] |"],
  ]) {
    const edit = continueList(strip(before), at(before), at(before));
    assert.equal(edit.value, strip(after));
    assert.equal(edit.start, at(after));
  }
});

test("Enter on an empty item ends the list, and plain text is left alone", () => {
  const text = "- milk\n- ";
  const edit = continueList(text, text.length, text.length);
  assert.equal(edit.value, "- milk\n");
  assert.equal(continueList("just text", 9, 9), null);
  assert.equal(continueList("- a selection", 2, 5), null); // only with a plain cursor
});

test("Tab and Shift+Tab move lines in and out", () => {
  const text = "- a\n- b";
  const inEdit = indent(text, 0, text.length, false);
  assert.equal(inEdit.value, "  - a\n  - b");
  assert.equal(indent(inEdit.value, 0, inEdit.value.length, true).value, text);
  assert.equal(indent("- a", 0, 3, true).value, "- a"); // nothing to take away
});

test("Toolbar buttons add and remove line prefixes", () => {
  assert.equal(toggleLinePrefix("a\nb", 0, 3, "- ").value, "- a\n- b");
  assert.equal(toggleLinePrefix("- a\n- b", 0, 7, "- ").value, "a\nb");
  assert.equal(toggleLinePrefix("- a", 0, 3, "- [ ] ").value, "- [ ] a"); // a bullet becomes a to-do
  assert.equal(toggleLinePrefix("## Title", 0, 8, "## ").value, "Title");
});

test("Bold wraps and unwraps the selection", () => {
  const on = wrap("say hi", 4, 6, "**");
  assert.deepEqual(on, { value: "say **hi**", start: 6, end: 8 });
  assert.equal(wrap(on.value, on.start, on.end, "**").value, "say hi");
});

test("toggleTask ticks only the item at the given place", () => {
  const md = "## Action items\n\n- [ ] Same text\n- [ ] Same text\n";
  const second = md.lastIndexOf("- [ ]");
  const ticked = toggleTask(md, second);
  assert.equal(ticked, "## Action items\n\n- [ ] Same text\n- [x] Same text\n");
  assert.equal(toggleTask(ticked, second), md);
  assert.equal(toggleTask(md, 0), md); // a heading has no checkbox
});
