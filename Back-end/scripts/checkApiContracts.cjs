const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const ts = require("typescript");

module.exports = function checkApiContracts() {
  const frontend = path.resolve(__dirname, "../../Front-end/src");
  const backend = fs.readFileSync(path.resolve(__dirname, "../src/routes/index.ts"), "utf8");
  const routes = [...backend.matchAll(/router\.(get|post|patch|put|delete)\("([^"]+)"/g)].map((match) => ({ method: match[1], pattern: new RegExp("^" + match[2].split("/").map((segment) => segment.startsWith(":") ? "[^/]+" : segment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("/") + "$", "i") }));
  const calls = [];
  function paths(node) {
    if (!node) return [];
    if (ts.isStringLiteralLike(node)) return [node.text];
    if (ts.isTemplateExpression(node)) return [node.head.text + node.templateSpans.map((part) => "parameter" + part.literal.text).join("")];
    if (ts.isConditionalExpression(node)) return [...paths(node.whenTrue), ...paths(node.whenFalse)];
    return [];
  }
  function inspect(file) {
    const source = ts.createSourceFile(file, fs.readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
    function visit(node) {
      if (ts.isCallExpression(node)) {
        const method = ts.isPropertyAccessExpression(node.expression) && node.expression.expression.getText(source) === "api" ? node.expression.name.text : node.expression.getText(source) === "useFeatureData" ? "get" : null;
        if (method && ["get", "post", "patch", "put", "delete"].includes(method)) for (const value of paths(node.arguments[0])) if (value.startsWith("/")) calls.push({ method, route: value.split("?")[0], file: path.relative(frontend, file), line: source.getLineAndCharacterOfPosition(node.getStart()).line + 1 });
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
  }
  function walk(directory) { for (const entry of fs.readdirSync(directory, { withFileTypes: true })) { const file = path.join(directory, entry.name); if (entry.isDirectory() && entry.name !== "test") walk(file); else if (/\.tsx?$/.test(entry.name)) inspect(file); } }
  walk(frontend);
  const missing = calls.filter((call) => !routes.some((route) => route.method === call.method && route.pattern.test(call.route)));
  assert.deepEqual(missing, [], "Chamada do frontend sem rota correspondente no backend");
  console.log(`PASS: ${calls.length} chamadas declaradas no frontend correspondem a métodos e rotas do backend.`);
};

if (require.main === module) module.exports();
