export type DiffKind = 'same' | 'added' | 'removed';

export interface DiffPart {
  id: number;
  kind: DiffKind;
  text: string;
}

type Entry = Omit<DiffPart, 'id'>;

const MAX_CELLS = 4000000;
const TOKEN_PATTERN = /\s+|[\p{L}\p{N}_]+|[^\s\p{L}\p{N}_]/gu;

function numbered(entries: Entry[]): DiffPart[] {
  return entries.map((entry, id) => ({...entry, id}));
}

function replaced(before: string[], after: string[]): Entry[] {
  return [
    ...before.map(text => ({kind: 'removed' as const, text})),
    ...after.map(text => ({kind: 'added' as const, text}))
  ];
}

function diffSequence(before: string[], after: string[]): Entry[] {
  if (before.length * after.length > MAX_CELLS) {
    return replaced(before, after);
  }
  const table = Array.from({length: before.length + 1}, () => new Array<number>(after.length + 1).fill(0));
  for (let i = before.length - 1; i >= 0; i--) {
    for (let j = after.length - 1; j >= 0; j--) {
      table[i][j] = before[i] === after[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }
  const result: Entry[] = [];
  let i = 0;
  let j = 0;
  while (i < before.length && j < after.length) {
    if (before[i] === after[j]) {
      result.push({kind: 'same', text: before[i]});
      i++;
      j++;
    } else if (table[i + 1][j] >= table[i][j + 1]) {
      result.push({kind: 'removed', text: before[i++]});
    } else {
      result.push({kind: 'added', text: after[j++]});
    }
  }
  return [...result, ...replaced(before.slice(i), after.slice(j))];
}

function merged(entries: Entry[]): Entry[] {
  const result: Entry[] = [];
  entries.forEach(entry => {
    const last = result[result.length - 1];
    if (last && last.kind === entry.kind) {
      last.text += entry.text;
    } else if (entry.text) {
      result.push({...entry});
    }
  });
  return result;
}

function diffWords(before: string, after: string): Entry[] {
  if (!before || !after) {
    return replaced(before ? [before] : [], after ? [after] : []);
  }
  return diffSequence(before.match(TOKEN_PATTERN) ?? [], after.match(TOKEN_PATTERN) ?? []);
}

export function diffText(before: string, after: string): DiffPart[] {
  const result: Entry[] = [];
  let removed: string[] = [];
  let added: string[] = [];
  const flush = () => {
    if (removed.length > 0 || added.length > 0) {
      result.push(...diffWords(removed.join('\n'), added.join('\n')), {kind: 'same', text: '\n'});
      removed = [];
      added = [];
    }
  };
  diffSequence(before.split('\n'), after.split('\n')).forEach(line => {
    if (line.kind === 'same') {
      flush();
      result.push({kind: 'same', text: `${line.text}\n`});
    } else if (line.kind === 'removed') {
      removed.push(line.text);
    } else {
      added.push(line.text);
    }
  });
  flush();
  const parts = merged(result);
  const last = parts[parts.length - 1];
  if (last && last.kind === 'same') {
    last.text = last.text.replace(/\n$/, '');
  }
  return numbered(parts.filter(part => part.text));
}

export function diffItems(before: string[], after: string[]): DiffPart[] {
  return numbered([
    ...before.filter(item => !after.includes(item)).map(text => ({kind: 'removed' as const, text})),
    ...after.map(text => ({kind: before.includes(text) ? 'same' as const : 'added' as const, text}))
  ]);
}
