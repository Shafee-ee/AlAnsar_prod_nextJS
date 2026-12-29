function collectMarkedText(node, characters = []) {
  if (node?.type === "text" && typeof node.text === "string") {
    const marks = Array.isArray(node.marks) ? node.marks : [];
    for (const character of Array.from(node.text)) characters.push({ character, marks });
    return characters;
  }
  if (node?.type === "hardBreak") {
    characters.push({ character: "\n", marks: [] });
    return characters;
  }
  const children = Array.isArray(node?.content) ? node.content : [];
  children.forEach((child, index) => {
    collectMarkedText(child, characters);
    if (index < children.length - 1 && node.type === "listItem") characters.push({ character: " ", marks: [] });
  });
  if (["paragraph", "heading", "listItem"].includes(node?.type)) characters.push({ character: "\n", marks: [] });
  return characters;
}

export function replaceRichDocumentText(document, value) {
  if (!document || !Array.isArray(document.content) || typeof value !== "string") return undefined;
  const markedText = document.content.flatMap((node) => collectMarkedText(node, []));
  while (markedText.at(-1)?.character === "\n") markedText.pop();
  const fallbackMarks = markedText.find((item) => item.marks.length)?.marks || [];
  let offset = 0;
  const content = value.split("\n").map((line) => {
    const lineCharacters = Array.from(line);
    const inline = [];
    for (const character of lineCharacters) {
      const marks = markedText[offset]?.marks || fallbackMarks;
      const previous = inline.at(-1);
      if (previous?.type === "text" && JSON.stringify(previous.marks || []) === JSON.stringify(marks)) previous.text += character;
      else inline.push({ type: "text", text: character, ...(marks.length ? { marks } : {}) });
      offset += 1;
    }
    offset += 1;
    return { type: "paragraph", content: inline };
  });
  return { type: "doc", content };
}
