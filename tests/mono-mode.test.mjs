import assert from "node:assert/strict";
import fs from "node:fs/promises";
import test from "node:test";

const [html, css, js] = await Promise.all([
  fs.readFile(new URL("../index.html", import.meta.url), "utf8"),
  fs.readFile(new URL("../styles.css", import.meta.url), "utf8"),
  fs.readFile(new URL("../app.js", import.meta.url), "utf8"),
]);

test("地图工具栏提供单色模式开关", () => {
  const start = html.indexOf('class="map-toolbar"');
  const toolbar = html.slice(start, html.indexOf("</div>", start));
  assert.match(toolbar, /id="monoToggle"/);
  assert.match(toolbar, />单色模式</);
  assert.match(toolbar, /aria-pressed="false"/);
});

test("单色模式覆盖点位、图例和侧栏色标", () => {
  assert.match(css, /html\.mono-mode\s*\{[^}]*--network-second:\s*var\(--network-first\)/);
  for (const network of ["first", "second"]) {
    const color = `var\\(--network-${network}\\)`;
    assert.match(css, new RegExp(`\\.pin\\.${network}::before\\s*\\{\\s*background:\\s*${color}`));
    assert.match(css, new RegExp(`\\.legend-dot\\.${network}\\s*\\{\\s*background:\\s*${color}`));
    assert.match(css, new RegExp(`\\.badge\\.${network}\\s*\\{\\s*--badge-color:\\s*${color}`));
  }
  assert.match(
    css,
    /\.badge\.first,\s*\.badge\.second\s*\{[^}]*background:\s*[^;]*var\(--badge-color\);?[^}]*\bcolor:\s*[^;]*var\(--badge-color\)/,
  );
});

test("单色模式由脚本切换并记忆偏好", () => {
  assert.match(js, /const MONO_MODE_STORAGE_KEY = "mhero-map-mono-mode"/);
  assert.match(js, /classList\.toggle\("mono-mode", enabled\)/);
  assert.match(js, /localStorage\.getItem\(MONO_MODE_STORAGE_KEY\)/);
  assert.match(js, /localStorage\.setItem\(MONO_MODE_STORAGE_KEY/);
  assert.match(js, /els\.monoToggle\.setAttribute\("aria-pressed"/);
});

test("静态资源仍使用相对路径", () => {
  assert.equal(/(?:src|href)="\/assets\//.test(html), false);
});
