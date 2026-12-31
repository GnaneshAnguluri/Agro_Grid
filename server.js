import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { seed } from "./planner.js";
import { act, view } from "./workflow.js";
export function createApp(file = "demo.sqlite") {
  const db = new DatabaseSync(file);
  db.exec(
    "CREATE TABLE IF NOT EXISTS history(id INTEGER PRIMARY KEY, data TEXT, request TEXT UNIQUE)",
  );
  const latest = () =>
    db.prepare("SELECT * FROM history ORDER BY id DESC LIMIT 1").get();
  const save = (s, id) =>
    db
      .prepare("INSERT INTO history(data,request) VALUES(?,?)")
      .run(JSON.stringify(s), id);
  if (!latest()) save(seed(), "seed");
  return createServer(async (req, res) => {
    const send = (code, data) => {
      res.writeHead(code, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      });
      res.end(JSON.stringify(data));
    };
    try {
      const path = req.url.split("?")[0];
      if (path !== "/api/v1") {
        const file = path === "/" ? "/index.html" : path;
        if (
          ![
            "/index.html",
            "/app.js",
            "/style.css",
            "/sw.js",
            "/map.js",
            "/receipt.schema.json",
          ].includes(file)
        )
          return send(404, {});
        const bytes = readFileSync("public" + file);
        res.setHeader(
          "Content-Type",
          {
            html: "text/html",
            css: "text/css",
            js: "text/javascript",
            json: "application/json",
          }[file.split(".").pop()] + "; charset=utf-8",
        );
        return res.end(bytes);
      }
      let body = "";
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 10000) throw Error("Input too long");
      }
      const user = req.headers["x-demo-role"];
      let row = latest(),
        s = JSON.parse(row.data);
      if (req.method === "POST") {
        const a = JSON.parse(body);
        if (!a.request) throw Error("Missing request ID");
        if (
          !db.prepare("SELECT id FROM history WHERE request=?").get(a.request)
        ) {
          if (a.rev !== row.id)
            return send(409, {
              error: "Trip changed. Refresh and review the latest terms.",
            });
          s = act(s, user, a);
          save(s, a.request);
          row = latest();
        }
      }
      send(200, { ...view(s, user), rev: row.id });
    } catch (e) {
      send(400, { error: e.message });
    }
  }).on("close", () => db.close());
}
if (import.meta.main)
  createApp().listen(4173, "127.0.0.1", () =>
    console.log("http://127.0.0.1:4173"),
  );
