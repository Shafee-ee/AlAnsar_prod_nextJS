import { Extension } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import Highlight from "@tiptap/extension-highlight";
import TextAlign from "@tiptap/extension-text-align";
import { Color, FontSize, TextStyle } from "@tiptap/extension-text-style";

const TextDirection = Extension.create({
  name: "richTextDirection",
  addGlobalAttributes() {
    return [{ types: ["paragraph", "heading"], attributes: {
      direction: {
        default: null,
        parseHTML: (element) => element.getAttribute("dir"),
        renderHTML: (attributes) => attributes.direction ? { dir: attributes.direction } : {},
      },
    } }];
  },
});

export function createRichTextEditorExtensions() {
  return [
    StarterKit.configure({
      heading: { levels: [2, 3] },
      blockquote: false,
      code: false,
      codeBlock: false,
      horizontalRule: false,
      strike: false,
    }),
    Highlight.configure({ multicolor: true }),
    TextStyle,
    Color,
    FontSize,
    TextAlign.configure({ types: ["paragraph", "heading"], alignments: ["left", "center", "right", "justify"] }),
    TextDirection,
  ];
}
