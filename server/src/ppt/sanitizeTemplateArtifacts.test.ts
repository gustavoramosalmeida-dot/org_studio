import assert from "node:assert/strict";
import test from "node:test";
import JSZip from "jszip";
import { stripArtifactsInJsZip, safeTruncateMeta } from "./sanitizeTemplateArtifacts.js";

test("stripArtifactsInJsZip removes known artifact substrings from slide XML", async () => {
  const xml = `<?xml version="1.0"?>
<root xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
  <a:t>Brq.com</a:t>
  <a:t>Você pode renomear as tags foo</a:t>
  <a:t>para ficar mais aderente à sua apresentação</a:t>
  <a:t>Slidescópia</a:t>
</root>`;
  const zip = new JSZip();
  zip.file("ppt/slides/slide1.xml", xml);
  const result = await stripArtifactsInJsZip(zip);
  const out = await zip.file("ppt/slides/slide1.xml")!.async("string");
  assert.ok(!/Brq\.com/i.test(out));
  assert.ok(!/Você pode renomear as tags/i.test(out));
  assert.ok(!/para ficar mais aderente à sua apresentação/i.test(out));
  assert.ok(!/Slidescópia/i.test(out));
  assert.ok(result.removed.length >= 1);
});

test("stripArtifactsInJsZip removes fragmented instruction runs in a:p with renomear", async () => {
  const xml = `<?xml version="1.0"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
<a:p><a:t>Você </a:t><a:t>pode </a:t><a:t>renomear</a:t><a:t> as </a:t><a:t>tags</a:t></a:p>
</p:sld>`;
  const zip = new JSZip();
  zip.file("ppt/slides/slide9.xml", xml);
  await stripArtifactsInJsZip(zip);
  const out = await zip.file("ppt/slides/slide9.xml")!.async("string");
  assert.ok(!/renomear/i.test(out));
  assert.ok(!/Você/i.test(out));
});

test("safeTruncateMeta adds ellipsis when over limit", () => {
  const s = "a".repeat(300);
  const t = safeTruncateMeta(s, 280);
  assert.equal(t.length, 280);
  assert.ok(t.endsWith("…"));
});
