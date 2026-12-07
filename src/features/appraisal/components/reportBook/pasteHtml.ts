// Word and Excel put far more on the clipboard than the editor keeps. The editor's schema already
// drops what is not on the whitelist; this reduces the parts the schema would misread:
//  - Word's lists are ordinary paragraphs marked `mso-list`, with the bullet / number typed as text;
//  - `<o:p>` filler and anything hidden (Excel's trailing `display:none` rows) would become empty blocks.
// Colours, sizes, alignment and indent are then read (and limited to the palette) by the extensions.

const LIST_STYLE = /mso-list:\s*(?!none)([^;]*)/i;
const ORDERED_MARKER = /^\s*[\p{L}\p{N}]+[.)]/u;

/** Consecutive `mso-list` paragraphs of one parent become nested `ul` / `ol`. */
const buildLists = (parent: Element) => {
  let stack: { level: number; id: string; list: Element; li: Element }[] = [];
  for (const child of Array.from(parent.children)) {
    const mso = child.tagName === 'P' ? LIST_STYLE.exec(child.getAttribute('style') ?? '') : null;
    if (!mso) {
      stack = [];
      continue;
    }
    const level = Number(/level(\d+)/i.exec(mso[1])?.[1] ?? 1);
    const id = /^\s*(l\d+)/i.exec(mso[1])?.[1] ?? ''; // Word's list number: two lists are two lists
    // the typed bullet / number sits in a span marked `mso-list:Ignore`
    const marker = Array.from(child.querySelectorAll('span')).find(s =>
      /mso-list:\s*ignore/i.test(s.getAttribute('style') ?? ''),
    );
    const ordered = ORDERED_MARKER.test(marker?.textContent ?? '');
    marker?.remove();

    const tag = ordered ? 'ol' : 'ul';
    while (stack.length && stack[stack.length - 1].level > level) stack.pop();
    let top = stack[stack.length - 1];
    // the same level, but another list (or another kind): it ends here and a new one starts
    if (top && top.level === level && (top.id !== id || top.list.tagName.toLowerCase() !== tag)) {
      stack.pop();
      top = stack[stack.length - 1];
    }
    const doc = child.ownerDocument;
    if (!top || top.level < level) {
      const list = doc.createElement(tag);
      if (top) top.li.appendChild(list);
      else child.before(list);
      top = { level, id, list, li: list };
      stack.push(top);
    }
    const li = doc.createElement('li');
    const p = doc.createElement('p');
    p.append(...Array.from(child.childNodes));
    li.appendChild(p);
    top.list.appendChild(li);
    top.li = li;
    child.remove();
  }
};

/** Clipboard HTML (a string) in, simpler HTML out. */
export const cleanPastedHtml = (html: string): string => {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const { body } = doc;
  body.querySelectorAll('*').forEach(el => {
    const hidden =
      (el as HTMLElement).style?.display === 'none' ||
      /mso-hide:\s*all/i.test(el.getAttribute('style') ?? '');
    if (hidden || el.tagName.toLowerCase() === 'o:p') el.remove();
  });
  // Excel / Word column widths are not kept; and a <col> in front of a table would make ProseMirror read the whole paste as a column group
  body.querySelectorAll('col, colgroup').forEach(el => el.remove());
  // Excel styles the cell, not the text in it: move the text styles onto its content
  body.querySelectorAll<HTMLElement>('td, th').forEach(cell => {
    const { color, fontSize, fontWeight, fontStyle, textDecoration } = cell.style;
    const style = Object.entries({
      color,
      'font-size': fontSize,
      'font-weight': fontWeight,
      'font-style': fontStyle,
      'text-decoration': textDecoration,
    })
      .filter(([, v]) => v)
      .map(([k, v]) => `${k}:${v}`)
      .join(';');
    if (!style || !cell.hasChildNodes()) return;
    const span = cell.ownerDocument.createElement('span');
    span.setAttribute('style', style);
    span.append(...Array.from(cell.childNodes));
    cell.appendChild(span);
  });
  const parents = new Set<Element>();
  body.querySelectorAll('p').forEach(p => {
    if (LIST_STYLE.test(p.getAttribute('style') ?? '') && p.parentElement)
      parents.add(p.parentElement);
  });
  parents.forEach(buildLists);
  return body.innerHTML;
};
