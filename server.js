import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { seed } from "./planner.js";
import { act, view } from "./workflow.js";
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
function canonical(v) {
  if (Array.isArray(v)) return "[" + v.map(canonical).join(",") + "]";
  if (v && typeof v === "object")
    return (
      "{" +
      Object.keys(v)
        .sort()
        .map((k) => JSON.stringify(k) + ":" + canonical(v[k]))
        .join(",") +
      "}"
    );
  return JSON.stringify(v);
}
export function createApp(file = "demo.sqlite") {
  const db = new DatabaseSync(file);
  db.exec("PRAGMA busy_timeout = 5000");
  if (file !== ":memory:") db.exec("PRAGMA journal_mode = WAL");
  db.exec(
    "CREATE TABLE IF NOT EXISTS history(id INTEGER PRIMARY KEY, data TEXT, request TEXT UNIQUE)",
  );
  db.exec(
    "CREATE TABLE IF NOT EXISTS requests(request TEXT PRIMARY KEY, role TEXT NOT NULL, payload TEXT NOT NULL)",
  );
  const latest = () =>
    db.prepare("SELECT * FROM history ORDER BY id DESC LIMIT 1").get();
  const save = (s, id) =>
    db
      .prepare("INSERT INTO history(data,request) VALUES(?,?)")
      .run(JSON.stringify(s), id);
  db.exec("BEGIN IMMEDIATE");
  try {
    if (!latest()) save(seed(), null);
    else db.exec("UPDATE history SET request = NULL WHERE id = 1 AND request = 'seed'");
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return createServer(async (req, res) => {
    const send = (code, data) => {
      res.writeHead(code, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      });
      res.end(JSON.stringify(data));
    };
    try {
      const path = (req.url || "/").split("?")[0];
      if (path !== "/api/v1") {
        if (req.method !== "GET" && req.method !== "HEAD")
          return send(405, { error: "Method not allowed" });
        const target = path === "/" ? "/index.html" : path;
        if (
          ![
            "/index.html",
            "/app.js",
            "/style.css",
            "/sw.js",
            "/map.js",
            "/i18n.js",
            "/receipt.schema.json",
          ].includes(target)
        )
          return send(404, {});
        const bytes = readFileSync(new URL("./public" + target, import.meta.url));
        res.setHeader(
          "Content-Type",
          {
            html: "text/html",
            css: "text/css",
            js: "text/javascript",
            json: "application/json",
          }[target.split(".").pop()] + "; charset=utf-8",
        );
        res.setHeader("X-Content-Type-Options", "nosniff");
        return res.end(req.method === "HEAD" ? undefined : bytes);
      }
      if (req.method !== "GET" && req.method !== "POST")
        return send(405, { error: "Method not allowed" });
      const chunks = [];
      let total = 0;
      for await (const chunk of req) {
        total += chunk.length;
        if (total > 10000) throw new HttpError(413, "Input too long");
        chunks.push(chunk);
      }
      const body = Buffer.concat(chunks).toString("utf8");
      const user = req.headers["x-demo-role"];
      if (typeof user !== "string" || !user)
        return send(400, { error: "Check the entered values" });
      if (req.method === "GET") {
        const row = latest();
        const s = JSON.parse(row.data);
        return send(200, { ...view(s, user), rev: row.id });
      }
      let a;
      try {
        a = JSON.parse(body);
      } catch {
        throw new HttpError(400, "Invalid JSON");
      }
      if (!a || typeof a !== "object" || Array.isArray(a))
        throw new HttpError(400, "Invalid request body");
      if (
        typeof a.request !== "string" ||
        !a.request.trim() ||
        a.request.length > 128
      )
        throw new HttpError(400, "Missing request ID");
      const payload = canonical(a);
      db.exec("BEGIN IMMEDIATE");
      let row, s;
      try {
        const prev = db
          .prepare("SELECT role, payload FROM requests WHERE request=?")
          .get(a.request);
        if (prev) {
          if (prev.role !== user || prev.payload !== payload) {
            db.exec("ROLLBACK");
            return send(409, {
              error: "Request ID already used with different parameters.",
            });
          }
          row = latest();
          s = JSON.parse(row.data);
          db.exec("COMMIT");
          return send(200, { ...view(s, user), rev: row.id });
        }
        row = latest();
        s = JSON.parse(row.data);
        if (a.rev !== row.id) {
          db.exec("ROLLBACK");
          return send(409, {
            error: "Trip changed. Refresh and review the latest terms.",
          });
        }
        s = act(s, user, a);
        const resultView = view(s, user);
        save(s, a.request);
        db.prepare(
          "INSERT INTO requests(request, role, payload) VALUES(?,?,?)",
        ).run(a.request, user, payload);
        row = latest();
        db.exec("COMMIT");
        return send(200, { ...resultView, rev: row.id });
      } catch (e) {
        try {
          db.exec("ROLLBACK");
        } catch {}
        throw e;
      }
    } catch (e) {
      if (e instanceof HttpError) return send(e.status, { error: e.message });
      if (e?.code === "ERR_SQLITE_ERROR")
        return send(500, { error: "Database error" });
      send(400, { error: e.message || "Bad request" });
    }
  }).on("close", () => db.close());
}
if (import.meta.main) {
  const server = createApp().listen(4173, "127.0.0.1", () =>
    console.log("http://127.0.0.1:4173"),
  );
  const stop = () => server.close(() => process.exit(0));
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}
