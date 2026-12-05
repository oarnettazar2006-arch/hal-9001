// Hook PreToolUse (Edit|Write) : avant de modifier un fichier d'interface, rappelle de suivre DESIGN.md.
// Muet pour le reste (back, API, mocks, tests). N'échoue jamais.
let d = "";
process.stdin.on("data", (c) => (d += c));
process.stdin.on("end", () => {
  try {
    const f = (JSON.parse(d).tool_input?.file_path || "").replaceAll("\\", "/");
    const interface_ = /\/frontend\//.test(f) && /\.(tsx|jsx|css)$/.test(f)
      && !/\/frontend\/(app\/api|lib\/api|lib\/mocks|tests)\//.test(f);
    if (interface_) {
      console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse",
        additionalContext: "Fichier d'interface : suis DESIGN.md et frontend/AGENTS.md (couleurs, polices, espaces, états, 44 px). Si tu ne les as pas lus dans cette session, lis-les avant d'écrire." } }));
    }
  } catch (e) { if (process.env.DEBUG_RAPPEL) console.error(e); }
  process.exit(0);
});
