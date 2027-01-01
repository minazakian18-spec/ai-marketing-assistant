import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import ts from "typescript";

// Transpile actual route/service modules in memory. Only framework request
// context, Supabase and network boundaries are mocked; no production files change.
export function serverLoader(mocks) {
  const root = path.resolve("src"),
    cache = new Map();
  const external = createRequire(import.meta.url);
  function load(filename) {
    filename = path.resolve(filename);
    if (cache.has(filename)) return cache.get(filename).exports;
    const mod = { exports: {} };
    cache.set(filename, mod);
    const source = fs.readFileSync(filename, "utf8");
    const js = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    }).outputText;
    function require(specifier) {
      if (Object.hasOwn(mocks, specifier)) return mocks[specifier];
      if (specifier === "server-only") return {};
      if (specifier.startsWith(".") || specifier.startsWith("@/")) {
        let resolved = specifier.startsWith("@/")
          ? path.join(root, specifier.slice(2))
          : path.resolve(path.dirname(filename), specifier);
        if (!path.extname(resolved)) resolved += ".ts";
        if (Object.hasOwn(mocks, resolved)) return mocks[resolved];
        return load(resolved);
      }
      return external(specifier);
    }
    new Function("require", "module", "exports", js)(require, mod, mod.exports);
    return mod.exports;
  }
  return load;
}

// Splits on the commas outside brackets and quotes.
function splitConditions(expr) {
  const parts = [];
  let depth = 0, quoted = false, part = "";
  for (const c of expr) {
    if (c === '"') quoted = !quoted;
    else if (!quoted && c === "(") depth++;
    else if (!quoted && c === ")") depth--;
    if (c === "," && !depth && !quoted) {
      parts.push(part);
      part = "";
    } else part += c;
  }
  return [...parts, part];
}

function condition(expr) {
  const group = /^(and|or)\((.*)\)$/s.exec(expr);
  if (group) {
    const parts = splitConditions(group[2]).map(condition);
    return group[1] === "and" ? (row) => parts.every((p) => p(row)) : (row) => parts.some((p) => p(row));
  }
  const [key, op, ...rest] = expr.split(".");
  const raw = rest.join(".").replace(/^"(.*)"$/s, "$1");
  const value = raw === "null" ? null : raw;
  if (op === "is") return (row) => (value === null ? row[key] === null || row[key] === undefined : row[key] === value);
  if (op === "eq") return (row) => String(row[key]) === raw;
  // Like SQL: a comparison with NULL is never true.
  if (op === "neq") return (row) => row[key] != null && String(row[key]) !== raw;
  if (op === "lt") return (row) => row[key] != null && row[key] < value;
  if (op === "gt") return (row) => row[key] != null && row[key] > value;
  if (op === "lte") return (row) => row[key] != null && row[key] <= value;
  if (op === "gte") return (row) => row[key] != null && row[key] >= value;
  throw new Error("or(): unsupported operator " + op);
}

export function memoryDb(tables, { uuid = false, maxRows } = {}) {
  function from(table) {
    let operation = "read",
      values,
      options,
      returning = false,
      countMode = false,
      head = false,
      slice = null,
      embed = null;
    const predicates = [];
    const sorters = [];
    const q = {
      select(columns, opts) {
        embed = typeof columns === "string" ? /(\w+)(?:!\w+_fkey)?(!inner)?\(/.exec(columns) : null;
        returning = true;
        countMode = !!opts?.count;
        head = !!opts?.head;
        return q;
      },
      eq(key, value) {
        predicates.push((row) => row[key] === value);
        return q;
      },
      match(values) {
        for (const [key, value] of Object.entries(values)) q.eq(key, value);
        return q;
      },
      in(key, values) {
        predicates.push((row) => values.includes(row[key]));
        return q;
      },
      neq(key, value) {
        predicates.push((row) => row[key] !== value);
        return q;
      },
      gt(key, value) {
        predicates.push((row) => row[key] > value);
        return q;
      },
      gte(key, value) {
        predicates.push((row) => row[key] >= value);
        return q;
      },
      ilike(key, pattern) {
        const needle = pattern.replace(/^%|%$/g, "").replace(/\\([\\%_])/g, "$1").toLowerCase();
        predicates.push((row) => String(row[key] ?? "").toLowerCase().includes(needle));
        return q;
      },
      lt(key, value) {
        predicates.push((row) => row[key] < value);
        return q;
      },
      lte(key, value) {
        predicates.push((row) => row[key] <= value);
        return q;
      },
      not(key, op, value) {
        predicates.push((row) => (op === "is" ? row[key] !== value && !(value === null && row[key] === undefined) : row[key] !== value));
        return q;
      },
      is(key, value) {
        predicates.push((row) => (value === null ? row[key] === null || row[key] === undefined : row[key] === value));
        return q;
      },
      // PostgREST or-filter, e.g. "lease_until.is.null,lease_until.lt.2026-...",
      // also nested: "and(or(a.eq.1,b.neq.2),or(...))".
      or(expr) {
        const parts = splitConditions(expr).map(condition);
        predicates.push((row) => parts.some((p) => p(row)));
        return q;
      },
      order(key, opts) {
        const dir = opts?.ascending === false ? -1 : 1;
        sorters.push((a, b) => (a[key] < b[key] ? -dir : a[key] > b[key] ? dir : 0));
        return q;
      },
      limit() {
        return q;
      },
      range(from, to) {
        slice = [from, to + 1];
        return q;
      },
      insert(value) {
        operation = "insert";
        values = value;
        return q;
      },
      upsert(value, opts) {
        operation = "upsert";
        values = value;
        options = opts;
        return q;
      },
      update(value) {
        operation = "update";
        values = value;
        return q;
      },
      delete() {
        operation = "delete";
        return q;
      },
      async maybeSingle() {
        const r = await execute();
        return { ...r, data: r.data?.[0] || null };
      },
      async single() {
        return q.maybeSingle();
      },
      then(resolve, reject) {
        return execute().then(resolve, reject);
      },
    };
    async function execute() {
      if (tables.failTable === table)
        return { data: null, error: { message: "simulated DB outage" } };
      const rows = (tables[table] ||= []);
      // Mirrors 202610120001_private_beta_ai_usage.sql: existing workspaces are approved.
      if (table === "workspaces" || table === "workspace_members") for (const row of rows) row.access_status ??= "approved";
      let selected = rows.filter((row) =>
        predicates.every((predicate) => predicate(row)),
      );
      if (operation === "insert" && Array.isArray(values)) {
        // Bulk insert: one row per element.
        selected = values.map((v) => ({ id: uuid ? crypto.randomUUID() : "id-" + rows.length, connection_generation: "generation-0", metadata: {}, ...v }));
        rows.push(...selected);
      } else if (operation === "upsert" && Array.isArray(values)) {
        // Bulk upsert: one row per element, matched on the conflict columns.
        const keys = options.onConflict.split(",");
        selected = values.map((v) => {
          const existing = rows.find((row) => keys.every((key) => row[key] === v[key]));
          if (existing) {
            if (!options.ignoreDuplicates) Object.assign(existing, v);
            return existing;
          }
          const row = { ...v };
          rows.push(row);
          return row;
        });
      } else if (operation === "insert" || operation === "upsert") {
        const existing =
          operation === "upsert" &&
          rows.find((row) =>
            options.onConflict
              .split(",")
              .every((key) => row[key] === values[key]),
          );
        if (existing) {
          if (!options.ignoreDuplicates) Object.assign(existing, values);
          selected = [existing];
        } else {
          const row = {
            id: uuid ? crypto.randomUUID() : "id-" + rows.length,
            connection_generation: "generation-0",
            metadata: {},
            ...values,
          };
          rows.push(row);
          selected = [row];
        }
      }
      if (operation === "update")
        selected.forEach((row) => Object.assign(row, values));
      if (operation === "delete")
        tables[table] = rows.filter((row) => !selected.includes(row));
      if (operation === "read" && sorters.length)
        selected = [...selected].sort((a, b) => {
          for (const s of sorters) {
            const r = s(a, b);
            if (r) return r;
          }
          return 0;
        });
      // PostgREST: "workspaces!inner(...)" adds the row that <name>_id points to.
      if (operation === "read" && embed && embed[1] !== "count") {
        const [, name, inner] = embed;
        if (tables.failTable === name) return { data: null, error: { message: "simulated DB outage" } };
        if (name === "workspaces") for (const row of tables.workspaces || []) row.access_status ??= "approved";
        selected = selected.map((row) => ({ ...row, [name]: (tables[name] || []).find((r) => r.id === row[name.replace(/s$/, "") + "_id"]) || null })).filter((row) => !inner || row[name]);
      }
      if (operation === "read" && slice) selected = selected.slice(...slice);
      return {
        data:
          head ? null : operation === "read" || returning ? structuredClone(selected.slice(0, maxRows)) : null,
        ...(countMode ? { count: selected.length } : {}),
        error: null,
      };
    }
    return q;
  }
  // The database decides itself who may change access (auth.uid(), confirmed
  // address), like supabase/migrations/20261222120000_owner_access.sql. The SQL
  // itself is tested in supabase/tests/owner_access_selftest.sql.
  async function access(name, args) {
    const no = (message) => ({ data: null, error: { code: "42501", message } });
    const user = (await self.auth?.getUser?.())?.data?.user;
    const admin = (id) => (tables.platform_admins || []).some((a) => a.user_id === id);
    if (!user?.email_confirmed_at || !admin(user.id)) return no("access_admin_only");
    const now = Date.now();
    const members = (tables.workspace_members || []).filter((m) => m.workspace_id === args.p_workspace);
    if (name === "set_member_access") {
      const m = members.find((x) => x.user_id === args.p_user);
      if (!m) return no("not_found");
      if (m.role === "OWNER") return no("owner_via_workspace");
      m.access_status = args.p_status;
      return { data: null, error: null };
    }
    const w = (tables.workspaces || []).find((x) => x.id === args.p_workspace && !x.deleted_at);
    if (!w) return no("not_found");
    if (members.some((m) => m.role === "OWNER" && admin(m.user_id)) && (args.p_status !== "approved" || args.p_until)) return no("admin_workspace");
    if (args.p_until && Date.parse(args.p_until) <= now) return no("invalid_until");
    const open = w.access_status === "approved" && (!w.access_until || Date.parse(w.access_until) > now);
    const resumed = args.p_status === "approved" && !open;
    Object.assign(w, { access_status: args.p_status, access_changed_at: new Date(now).toISOString(), access_until: args.p_status === "approved" ? args.p_until : null, ...(resumed ? { access_from: new Date(now).toISOString() } : {}) });
    (tables.audit_logs ||= []).push({ workspace_id: w.id, actor_id: user.id, event: "beta_access_" + args.p_status });
    return { data: { resumed }, error: null };
  }
  const self = { from, rpc: async (name, args) => {
    if (name === "set_workspace_access" || name === "set_member_access") return access(name, args);
    if (name === "save_workspace_with_unsubscribes") {
      const { p_workspace: workspace, p_version: version, p_data: data, p_unsubscribes: unsubscribes } = args;
      const profile = tables.business_profiles.find((p) => p.workspace_id === workspace && p.version === version);
      if (!profile) return { data: null, error: null };
      Object.assign(profile, { data, version: version + 1 });
      for (const { email, hash } of unsubscribes) {
        const subscriber = tables.newsletter_subscribers.find((s) => s.workspace_id === workspace && s.email_normalized === email && s.status !== "unsubscribed");
        if (subscriber) {
          Object.assign(subscriber, { status: "unsubscribed", synced_at: null, confirm_token_hash: null });
          tables.newsletter_consent_events.push({ workspace_id: workspace, subscriber_id: subscriber.id, event: "unsubscribe", method: "mavix_user" });
        }
        if (!tables.email_suppressions.some((s) => s.workspace_id === workspace && s.email_hash === hash)) {
          tables.email_suppressions.push({ workspace_id: workspace, email_hash: hash, reason: subscriber ? "unsubscribed" : "manual" });
        }
      }
      return { data: profile.version, error: null };
    }
    if (name === "ai_budget_snapshot") {
      if (tables.failTable === "ai_usage") return { data: null, error: { code: "42P01" } };
      const { p_workspace: workspace, p_user: user, p_month: month, p_day: day, p_period: period, p_recent: recent } = args;
      const rows = tables.ai_usage || [];
      const scoped = rows.filter((r) => r.workspace_id === workspace);
      const own = rows.filter((r) => r.user_id === user);
      const active = (r) => r.status === "pending" && r.created_at >= recent;
      const features = {};
      for (const r of scoped.filter((r) => r.created_at >= period && (r.status === "succeeded" || active(r)))) {
        features[r.feature] = (features[r.feature] || 0) + 1;
      }
      return { data: {
        globalCost: rows.filter((r) => r.created_at >= month || active(r)).reduce((cost, r) => cost + Number(r.cost_micro_usd || 0), 0),
        workspaceTokens: scoped.filter((r) => r.created_at >= month).reduce((sum, r) => sum + (r.input_tokens || 0) + (r.output_tokens || 0), 0),
        daily: own.filter((r) => r.created_at >= day && r.model !== "refused").length,
        running: own.filter(active).length,
        features,
      }, error: null };
    }
    return { data: true, error: null };
  } };
  return self;
}
