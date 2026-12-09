// Text helpers for the notes box and the summary checkboxes. No React here, so they are easy to test.

export type Edit = { value: string; start: number; end: number };

const lineStart = (text: string, pos: number) => text.lastIndexOf("\n", pos - 1) + 1;
const lineEnd = (text: string, pos: number) => {
  const end = text.indexOf("\n", pos);
  return end === -1 ? text.length : end;
};

// "  - [ ] " or "3. " at the start of a line: the part a new line should repeat
const LIST = /^(\s*)(?:([-*+])\s(\[[ xX]\]\s)?|(\d+)([.)])\s)/;

// Enter inside a list item starts the next item. Enter on an empty item ends the list.
// Returns null when Enter should just do what it normally does.
export function continueList(value: string, start: number, end: number): Edit | null {
  if (start !== end) return null;
  const from = lineStart(value, start);
  const line = value.slice(from, start);
  const match = LIST.exec(line);
  if (!match) return null;
  const [marker, indent, bullet, task, num, dot] = match;
  if (line.trim() === marker.trim() && lineEnd(value, start) === start) {
    // empty item: remove the marker instead of adding another
    return { value: value.slice(0, from) + value.slice(start), start: from, end: from };
  }
  const next = bullet ? `${indent}${bullet} ${task ? "[ ] " : ""}` : `${indent}${Number(num) + 1}${dot} `;
  const insert = "\n" + next;
  return { value: value.slice(0, start) + insert + value.slice(end), start: start + insert.length, end: start + insert.length };
}

// Tab and Shift+Tab move the selected lines in or out by two spaces
export function indent(value: string, start: number, end: number, out: boolean): Edit {
  const from = lineStart(value, start);
  const to = lineEnd(value, end);
  const lines = value.slice(from, to).split("\n");
  let first = 0;
  let total = 0;
  const changed = lines.map((line, i) => {
    let delta = 2;
    let next = "  " + line;
    if (out) {
      delta = -Math.min(2, line.length - line.trimStart().length);
      next = line.slice(-delta);
    }
    if (i === 0) first = delta;
    total += delta;
    return next;
  });
  return {
    value: value.slice(0, from) + changed.join("\n") + value.slice(to),
    start: Math.max(from, start + first),
    end: end + total,
  };
}

// Toolbar buttons: put "# ", "- " or "- [ ] " in front of the selected lines, or take it off
export function toggleLinePrefix(value: string, start: number, end: number, prefix: string): Edit {
  const from = lineStart(value, start);
  const to = lineEnd(value, end);
  const lines = value.slice(from, to).split("\n");
  const strip = (line: string) => line.replace(/^(\s*)(#{1,6}\s|[-*+]\s\[[ xX]\]\s|[-*+]\s|\d+[.)]\s)/, "$1");
  const allHave = lines.every((line) => line.trimStart().startsWith(prefix));
  const changed = lines.map((line) => {
    const body = strip(line);
    if (allHave) return body;
    const lead = body.length - body.trimStart().length;
    return body.slice(0, lead) + prefix + body.slice(lead);
  });
  const text = changed.join("\n");
  return { value: value.slice(0, from) + text + value.slice(to), start: from + text.length, end: from + text.length };
}

// Bold: wrap the selection in ** **, or unwrap it
export function wrap(value: string, start: number, end: number, mark: string): Edit {
  const before = value.slice(start - mark.length, start);
  const after = value.slice(end, end + mark.length);
  if (before === mark && after === mark) {
    return {
      value: value.slice(0, start - mark.length) + value.slice(start, end) + value.slice(end + mark.length),
      start: start - mark.length,
      end: end - mark.length,
    };
  }
  return {
    value: value.slice(0, start) + mark + value.slice(start, end) + mark + value.slice(end),
    start: start + mark.length,
    end: end + mark.length,
  };
}

// Tick or untick the checkbox of the task list item that starts at `offset` in the markdown.
// react-markdown tells us where each list item starts, so this finds the right one even
// when two items have the same text.
export function toggleTask(markdown: string, offset: number): string {
  const end = lineEnd(markdown, offset);
  const line = markdown.slice(offset, end);
  const box = /\[([ xX])\]/.exec(line);
  if (!box) return markdown;
  const at = offset + box.index + 1;
  const mark = box[1] === " " ? "x" : " ";
  return markdown.slice(0, at) + mark + markdown.slice(at + 1);
}
