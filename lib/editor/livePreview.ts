import { HighlightStyle, syntaxHighlighting, syntaxTree } from "@codemirror/language";
import {
  StateEffect,
  StateField,
  type EditorState,
  type Extension,
  type Range,
} from "@codemirror/state";
import { Decoration, EditorView, WidgetType, type DecorationSet } from "@codemirror/view";
import { tags } from "@lezer/highlight";
import katex from "katex";
import { getMediaBlob } from "@/lib/db/database";

/**
 * Shows Markdown formatted in place while it is edited. The document itself stays plain
 * Markdown: syntax is only hidden, and comes back when the cursor touches it.
 */

const MEDIA_PREFIX = "nascard-media://";
const MATH_REGEX = /\$\$([\s\S]+?)\$\$|\$([^\n$]+?)\$/g;
const CLOZE_REGEX = /\{\{c(\d+)::([\s\S]*?)(::[\s\S]*?)?\}\}/g;

class ImageWidget extends WidgetType {
  constructor(
    readonly src: string,
    readonly alt: string
  ) {
    super();
  }

  eq(other: ImageWidget) {
    return other.src === this.src && other.alt === this.alt;
  }

  toDOM(view: EditorView) {
    const wrapper = document.createElement("span");
    wrapper.className = "cm-md-image";
    const img = document.createElement("img");
    img.alt = this.alt;
    img.draggable = false;
    img.onload = () => view.requestMeasure();
    const showMissing = () => {
      wrapper.textContent = "Image not found";
      view.requestMeasure();
    };
    img.onerror = showMissing;
    wrapper.append(img);

    if (this.src.startsWith(MEDIA_PREFIX)) {
      getMediaBlob(this.src.slice(MEDIA_PREFIX.length)).then((asset) => {
        if (wrapper.dataset.destroyed) return;
        if (!asset) return showMissing();
        img.src = URL.createObjectURL(asset.data);
      }, showMissing);
    } else {
      img.src = this.src;
    }
    return wrapper;
  }

  // Equal widgets share one element, so its state is kept on the element, not on `this`
  destroy(dom: HTMLElement) {
    dom.dataset.destroyed = "true";
    const url = dom.querySelector("img")?.src;
    if (url?.startsWith("blob:")) URL.revokeObjectURL(url);
  }

  ignoreEvent() {
    return false;
  }
}

class MathWidget extends WidgetType {
  constructor(
    readonly tex: string,
    readonly display: boolean
  ) {
    super();
  }

  eq(other: MathWidget) {
    return other.tex === this.tex && other.display === this.display;
  }

  toDOM() {
    const span = document.createElement("span");
    span.innerHTML = katex.renderToString(this.tex, {
      displayMode: this.display,
      throwOnError: false,
    });
    return span;
  }

  ignoreEvent() {
    return false;
  }
}

class TextWidget extends WidgetType {
  constructor(
    readonly text: string,
    readonly className: string
  ) {
    super();
  }

  eq(other: TextWidget) {
    return other.text === this.text && other.className === this.className;
  }

  toDOM() {
    const span = document.createElement("span");
    span.className = this.className;
    span.textContent = this.text;
    return span;
  }

  ignoreEvent() {
    return false;
  }
}

const hidden = Decoration.replace({});
const clozeMark = Decoration.mark({ class: "cm-md-cloze" });
const inlineCodeMark = Decoration.mark({ class: "cm-md-code" });
const quoteLine = Decoration.line({ class: "cm-md-quote" });
const codeLine = Decoration.line({ class: "cm-md-codeblock" });

interface Span {
  from: number;
  to: number;
}

export interface LivePreview {
  decorations: DecorationSet;
  /** Pasted images, which the cursor steps over and deletes as one unit */
  atoms: DecorationSet;
}

export function buildLivePreview(
  state: EditorState,
  { focused, cloze }: { focused: boolean; cloze: boolean }
): LivePreview {
  const { doc } = state;
  const text = doc.toString();
  const decorations: Range<Decoration>[] = [];
  const atoms: Range<Decoration>[] = [];

  const isTouched = (from: number, to: number) =>
    focused && state.selection.ranges.some((r) => r.from <= to && r.to >= from);
  const hide = (from: number, to: number) => {
    if (to > from) decorations.push(hidden.range(from, to));
  };

  // Math is not part of the Markdown grammar, so find it first and keep other rules out of it
  const code: Span[] = [];
  syntaxTree(state).iterate({
    enter: ({ name, from, to }) => {
      if (["InlineCode", "FencedCode", "CodeBlock", "Image", "URL"].includes(name)) {
        code.push({ from, to });
      }
    },
  });
  const overlaps = (spans: Span[], from: number, to: number) =>
    spans.some((s) => s.from < to && s.to > from);

  const math: Span[] = [];
  for (const match of text.matchAll(MATH_REGEX)) {
    const from = match.index;
    const to = from + match[0].length;
    if (text[from - 1] === "\\" || overlaps(code, from, to)) continue;
    math.push({ from, to });
    if (!isTouched(from, to)) {
      const widget = new MathWidget(match[1] ?? match[2], match[1] !== undefined);
      decorations.push(Decoration.replace({ widget }).range(from, to));
    }
  }

  syntaxTree(state).iterate({
    enter: (node) => {
      const { name, from, to } = node;
      if (name !== "Document" && math.some((m) => m.from <= from && m.to >= to)) return false;

      switch (name) {
        case "Image": {
          const url = node.node.getChild("URL");
          if (!url) return false;
          const src = text.slice(url.from, url.to);
          const isMedia = src.startsWith(MEDIA_PREFIX);
          if (!isMedia && (!/^https?:\/\/./i.test(src) || isTouched(from, to))) return false;
          const alt = /^!\[([^\]]*)\]/.exec(text.slice(from, to))?.[1] ?? "";
          const range = Decoration.replace({ widget: new ImageWidget(src, alt) }).range(from, to);
          decorations.push(range);
          if (isMedia) atoms.push(range);
          return false;
        }
        case "HeaderMark": {
          const line = doc.lineAt(from);
          // Underlined (Setext) headings keep their marker
          if (text[from] !== "#" || isTouched(line.from, line.to)) return;
          hide(from, Math.min(line.to, text[to] === " " ? to + 1 : to));
          return;
        }
        case "EmphasisMark":
        case "StrikethroughMark": {
          const parent = node.node.parent;
          if (parent && !isTouched(parent.from, parent.to)) hide(from, to);
          return;
        }
        case "InlineCode": {
          decorations.push(inlineCodeMark.range(from, to));
          if (!isTouched(from, to)) {
            for (const mark of node.node.getChildren("CodeMark")) hide(mark.from, mark.to);
          }
          return false;
        }
        case "Link": {
          const marks = node.node.getChildren("LinkMark");
          if (!node.node.getChild("URL") || marks.length < 2 || isTouched(from, to)) return;
          hide(marks[0].from, marks[0].to);
          hide(marks[1].from, to);
          return;
        }
        case "ListMark": {
          if (node.node.parent?.parent?.name !== "BulletList" || isTouched(from, to)) return;
          const widget = new TextWidget("•", "cm-md-bullet");
          decorations.push(Decoration.replace({ widget }).range(from, to));
          return;
        }
        case "HorizontalRule": {
          if (isTouched(from, to)) return;
          const widget = new TextWidget("", "cm-md-rule");
          decorations.push(Decoration.replace({ widget }).range(from, to));
          return;
        }
        case "Blockquote":
        case "FencedCode": {
          const last = doc.lineAt(to).number;
          for (let n = doc.lineAt(from).number; n <= last; n++) {
            const mark = name === "Blockquote" ? quoteLine : codeLine;
            decorations.push(mark.range(doc.line(n).from));
          }
          return;
        }
        case "QuoteMark": {
          const line = doc.lineAt(from);
          if (!isTouched(line.from, line.to)) hide(from, text[to] === " " ? to + 1 : to);
          return;
        }
      }
    },
  });

  if (cloze) {
    for (const match of text.matchAll(CLOZE_REGEX)) {
      const from = match.index;
      const to = from + match[0].length;
      const answerFrom = from + `{{c${match[1]}::`.length;
      const answerTo = answerFrom + match[2].length;
      if (answerTo > answerFrom) decorations.push(clozeMark.range(answerFrom, answerTo));
      if (isTouched(from, to)) continue;
      const widget = new TextWidget(match[1], "cm-md-cloze-number");
      decorations.push(Decoration.replace({ widget }).range(from, answerFrom));
      hide(answerTo, to);
    }
  }

  return {
    decorations: Decoration.set(decorations, true),
    atoms: Decoration.set(atoms, true),
  };
}

export const setEditorFocused = StateEffect.define<boolean>();

const focusedField = StateField.define<boolean>({
  create: () => false,
  update: (value, tr) => {
    for (const effect of tr.effects) if (effect.is(setEditorFocused)) value = effect.value;
    return value;
  },
});

const highlightStyle = HighlightStyle.define([
  { tag: tags.heading1, fontSize: "1.5em", fontWeight: "700" },
  { tag: tags.heading2, fontSize: "1.3em", fontWeight: "700" },
  { tag: tags.heading3, fontSize: "1.15em", fontWeight: "600" },
  { tag: [tags.heading4, tags.heading5, tags.heading6], fontWeight: "600" },
  { tag: tags.strong, fontWeight: "700" },
  { tag: tags.emphasis, fontStyle: "italic" },
  { tag: tags.strikethrough, textDecoration: "line-through" },
  { tag: tags.link, color: "var(--mui-palette-info-main)" },
  { tag: [tags.processingInstruction, tags.url], color: "var(--mui-palette-text-secondary)" },
]);

export function livePreview({ cloze }: { cloze: boolean }): Extension {
  const preview = StateField.define<LivePreview>({
    create: (state) => buildLivePreview(state, { focused: state.field(focusedField), cloze }),
    update: (value, tr) => {
      const focused = tr.state.field(focusedField);
      const changed =
        tr.docChanged ||
        tr.selection !== undefined ||
        focused !== tr.startState.field(focusedField) ||
        syntaxTree(tr.state) !== syntaxTree(tr.startState);
      return changed ? buildLivePreview(tr.state, { focused, cloze }) : value;
    },
    provide: (field) => [
      EditorView.decorations.from(field, (v) => v.decorations),
      EditorView.atomicRanges.of((view) => view.state.field(field).atoms),
    ],
  });

  return [
    focusedField,
    EditorView.focusChangeEffect.of((_, focused) => setEditorFocused.of(focused)),
    preview,
    syntaxHighlighting(highlightStyle),
  ];
}
