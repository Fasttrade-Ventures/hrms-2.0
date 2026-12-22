import "./letters.css";

/** Groups lines into paragraphs: a blank line starts a new paragraph, other lines stay together. */
export function groupParagraphs(lines: string[]): string[] {
  const blocks: string[] = [];
  let current: string[] = [];
  for (const line of lines) {
    if (line.trim() === "") {
      if (current.length) blocks.push(current.join("\n"));
      current = [];
    } else {
      current.push(line);
    }
  }
  if (current.length) blocks.push(current.join("\n"));
  return blocks;
}

/** Renders the letter text the employee is signing. Same text as the PDF. */
export function LetterBody({ paragraphs }: { paragraphs: string[] }) {
  return (
    <div className="letter-body">
      {groupParagraphs(paragraphs).map((block, index) => (
        <p className="letter-body-line" key={index}>
          {block}
        </p>
      ))}
    </div>
  );
}
