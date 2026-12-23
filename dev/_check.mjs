import fs from "fs";

const html = fs.readFileSync("./index.html", "utf8");
const files = ["assets/data.js", "assets/engine.js", "assets/app.js"];

let ok = true;
const js = files.map(f => {
  const code = fs.readFileSync(f, "utf8");
  try { new Function(code); console.log("✔ 语法通过: " + f); }
  catch (e) { console.log("✘ 语法错误 " + f + ": " + e.message); ok = false; }
  return code;
}).join("\n");

// JS 里引用的 #id 必须在 HTML 里存在
const refIds = new Set([...js.matchAll(/[$(]\("#([A-Za-z0-9_-]+)"\)/g)].map(x => x[1]));
const defined = new Set([...html.matchAll(/id="([A-Za-z0-9_-]+)"/g)].map(x => x[1]));
const DYNAMIC = new Set(["curve","prog"]);   // 渲染时动态生成
const missing = [...refIds].filter(i => !defined.has(i) && !DYNAMIC.has(i));
if (missing.length) { console.log("✘ 缺失 id: " + missing.join(", ")); ok = false; }
else console.log("✔ 所有 DOM id 引用都有对应元素（" + refIds.size + " 个）");

// 引用的本地资源必须存在
for (const m of html.matchAll(/(?:src|href)="(?!https?:)([^"]+)"/g)) {
  const p = m[1];
  if (/^(data:|#)/.test(p)) continue;   // data URI 与锚点不算本地文件
  if (!fs.existsSync(p)) { console.log("✘ 引用的本地文件不存在: " + p); ok = false; }
  else console.log("✔ 资源就位: " + p);
}

// 标签配对粗查
const cnt = t => (html.match(new RegExp("<" + t + "[ >]", "g")) || []).length;
const cntc = t => (html.match(new RegExp("</" + t + ">", "g")) || []).length;
if (cnt("div") !== cntc("div")) { console.log("✘ div 标签不配对"); ok = false; }
if (cnt("script") !== cntc("script")) { console.log("✘ script 标签不配对"); ok = false; }

console.log("index.html " + (Buffer.byteLength(html) / 1024).toFixed(1) + " KB");
process.exit(ok ? 0 : 1);
