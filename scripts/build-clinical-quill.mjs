import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const [upstreamPath] = process.argv.slice(2);
if (!upstreamPath) throw new Error('Provide the Quill 2.0.3 dist/quill.js from the official npm package.');

const upstream = readFileSync(upstreamPath, 'utf8');
const integrity = createHash('sha384').update(upstream).digest('base64');
if (integrity !== 'utBUCeG4SYaCm4m7GQZYr8Hy8Fpy3V4KGjBZaf4WTKOcwhCYpt/0PfeEe3HNlwx8') {
  throw new Error('Unexpected upstream Quill 2.0.3 distribution.');
}

// CVE-2025-15056. Export embed data through DOM attributes and text nodes.
// Quill also uses this serializer for ordinary copy and cut.
const patches = [
  ['html(){const{formula:t}=this.value();return`<span>${t}</span>`}', `html(){
    const node = this.domNode.ownerDocument.createElement("span");
    node.textContent = this.value().formula ?? "";
    return node.outerHTML;
  }`],
  ['html(){const{video:t}=this.value();return`<a href="${t}">${t}</a>`}', `html(){
    const doc = this.domNode.ownerDocument;
    const value = this.value().video;
    const text = doc.createElement("span");
    text.textContent = value ?? "";
    try {
      const url = new URL(value, doc.baseURI);
      if (url.protocol === "https:" || url.protocol === "http:") {
        const link = doc.createElement("a");
        link.href = url.href;
        link.textContent = value;
        return link.outerHTML;
      }
    } catch {
      // If the source cannot be represented as a web link, keep readable text.
    }
    return text.outerHTML;
  }`],
];

let output = upstream;
for (const [original, replacement] of patches) {
  if (output.split(original).length !== 2) throw new Error('Expected exactly one Quill serializer to patch.');
  output = output.replace(original, () => replacement);
}
output = output.replace(/^\/\/# sourceMappingURL=quill\.js\.map\s*$/m, '').trimEnd();
const target = new URL('../assets/vendor/quill/quill-2.0.3-gc.1.js', import.meta.url);
writeFileSync(target, '/*! Quill 2.0.3 with GC security patch 1. See LICENSE and scripts/build-clinical-quill.mjs. */\n' + output + '\n');
