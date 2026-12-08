// Word's colour picker, with the Office default theme: ten theme columns (a base and five
// variations under it), ten standard colours, and the colours the viewer used last.

type Shade = { kind: 'lighter' | 'darker'; n: number };
interface ThemeColumn {
  /** i18n key under `reportBook.editor.colors.theme`. */
  key:
    | 'white'
    | 'black'
    | 'lightGray'
    | 'blueGray'
    | 'blue'
    | 'orange'
    | 'gray'
    | 'gold'
    | 'deepBlue'
    | 'green';
  base: string;
  /** The five rows under the base, top to bottom. */
  shades: { hex: string; shade: Shade }[];
}

const lighter = (n: number): Shade => ({ kind: 'lighter', n });
const darker = (n: number): Shade => ({ kind: 'darker', n });
const column = (key: ThemeColumn['key'], base: string, rows: [string, Shade][]): ThemeColumn => ({
  key,
  base,
  shades: rows.map(([hex, shade]) => ({ hex, shade })),
});
/** An accent column: lighter 80 / 60 / 40, darker 25 / 50. */
const accent = (key: ThemeColumn['key'], base: string, hexes: string[]) =>
  column(key, base, [
    [hexes[0], lighter(80)],
    [hexes[1], lighter(60)],
    [hexes[2], lighter(40)],
    [hexes[3], darker(25)],
    [hexes[4], darker(50)],
  ]);

export const THEME_COLUMNS: ThemeColumn[] = [
  column('white', '#ffffff', [
    ['#f2f2f2', darker(5)],
    ['#d9d9d9', darker(15)],
    ['#bfbfbf', darker(25)],
    ['#a6a6a6', darker(35)],
    ['#808080', darker(50)],
  ]),
  column('black', '#000000', [
    ['#7f7f7f', lighter(50)],
    ['#595959', lighter(35)],
    ['#3f3f3f', lighter(25)],
    ['#262626', lighter(15)],
    ['#0c0c0c', lighter(5)],
  ]),
  column('lightGray', '#e7e6e6', [
    ['#d0cece', darker(10)],
    ['#aeaaaa', darker(25)],
    ['#757070', darker(50)],
    ['#3a3838', darker(75)],
    ['#181717', darker(90)],
  ]),
  accent('blueGray', '#44546a', ['#d6dce5', '#acb9ca', '#8497b0', '#323f4f', '#222a35']),
  accent('blue', '#5b9bd5', ['#deebf7', '#bdd7ee', '#9dc3e6', '#2e75b6', '#1f4e79']),
  accent('orange', '#ed7d31', ['#fbe5d6', '#f8cbad', '#f4b183', '#c55a11', '#843c0c']),
  accent('gray', '#a5a5a5', ['#ededed', '#dbdbdb', '#c9c9c9', '#7b7b7b', '#525252']),
  accent('gold', '#ffc000', ['#fff2cc', '#ffe699', '#ffd966', '#bf9000', '#7f6000']),
  accent('deepBlue', '#4472c4', ['#d9e2f3', '#b4c7e7', '#8faadc', '#2f5597', '#1f3864']),
  accent('green', '#70ad47', ['#e2f0d9', '#c5e0b4', '#a9d18e', '#548235', '#385723']),
];

export const STANDARD_COLORS = [
  { key: 'darkRed', hex: '#c00000' },
  { key: 'red', hex: '#ff0000' },
  { key: 'orange', hex: '#ffc000' },
  { key: 'yellow', hex: '#ffff00' },
  { key: 'lightGreen', hex: '#92d050' },
  { key: 'green', hex: '#00b050' },
  { key: 'lightBlue', hex: '#00b0f0' },
  { key: 'blue', hex: '#0070c0' },
  { key: 'darkBlue', hex: '#002060' },
  { key: 'purple', hex: '#7030a0' },
] as const;

const RECENT_KEY = 'cas.reportBook.recentColors';
const RECENT_MAX = 8;

/** The colours this viewer used last, newest first. Storage may be blocked or hold junk: then none. */
export const loadRecentColors = (): string[] => {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(list)
      ? list
          .filter((c): c is string => typeof c === 'string' && /^#[0-9a-f]{6}$/.test(c))
          .slice(0, RECENT_MAX)
      : [];
  } catch {
    return [];
  }
};

/** Puts `color` first in the recent list (once), and returns the new list. */
export const rememberColor = (color: string): string[] => {
  const next = [color, ...loadRecentColors().filter(c => c !== color)].slice(0, RECENT_MAX);
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // a full or blocked storage: the colour is still applied, only not remembered
  }
  return next;
};
