// In-memory stand-in for the Prisma client generated from prisma/schema.prisma (MongoDB).
// It reproduces the behaviour that authorization bugs depend on, not the whole Prisma API:
//   - `undefined` values in `where` are dropped, so `where: { userId: undefined }` matches every row;
//   - findUnique/update/delete/upsert need a unique selector (`id`, `email`, `playgroundId`, or a compound
//     key such as `userId_playgroundId`), plus any extra filters; missing rows make update/delete throw P2025;
//   - unique constraints throw P2002, unknown or invalid arguments throw a validation error;
//   - `select`/`include` shape the result, and returned rows are copies of the stored ones;
//   - deleting a playground or a user cascades like the schema's `onDelete: Cascade`.

const SCHEMA = {
  user: {
    scalars: ["id", "name", "email", "image", "role", "createdAt", "updatedAt"],
    required: ["email"],
    defaults: { role: () => "USER", createdAt: () => new Date(), updatedAt: () => new Date() },
    enums: { role: ["ADMIN", "USER", "PREMIUM_USER"] },
    unique: [["id"], ["email"]],
    relations: {
      accounts: { model: "account", many: true, key: "userId" },
      myPlayground: { model: "starMark", many: true, key: "userId" },
      chatMessages: { model: "chatMessage", many: true, key: "userId" },
      staredPlayground: { model: "playground", many: true, key: "userId" },
    },
    cascade: ["accounts", "myPlayground", "chatMessages", "staredPlayground"],
  },
  account: {
    scalars: [
      "id", "userId", "type", "provider", "providerAccountId", "refreshToken", "accessToken",
      "expiresAt", "tokenType", "scope", "idToken", "sessionState",
    ],
    required: ["userId", "type", "provider", "providerAccountId"],
    defaults: {},
    enums: {},
    unique: [["id"], ["provider", "providerAccountId"]],
    relations: { user: { model: "user", many: false, key: "userId" } },
    cascade: [],
  },
  playground: {
    scalars: ["id", "title", "description", "template", "createdAt", "updatedAt", "userId"],
    required: ["title", "userId"],
    defaults: { template: () => "REACT", createdAt: () => new Date(), updatedAt: () => new Date() },
    enums: { template: ["REACT", "NEXTJS", "EXPRESS", "VUE", "HONO", "ANGULAR"] },
    unique: [["id"]],
    relations: {
      templateFiles: { model: "templateFile", many: true, key: "playgroundId" },
      Starmark: { model: "starMark", many: true, key: "playgroundId" },
      user: { model: "user", many: false, key: "userId" },
    },
    cascade: ["templateFiles", "Starmark"],
  },
  starMark: {
    scalars: ["id", "userId", "playgroundId", "isMarked", "createdAt"],
    required: ["userId", "playgroundId", "isMarked"],
    defaults: { createdAt: () => new Date() },
    enums: {},
    unique: [["id"], ["userId", "playgroundId"]],
    relations: {
      user: { model: "user", many: false, key: "userId" },
      playground: { model: "playground", many: false, key: "playgroundId" },
    },
    cascade: [],
  },
  templateFile: {
    scalars: ["id", "content", "createdAt", "updatedAt", "playgroundId"],
    required: ["content", "playgroundId"],
    defaults: { createdAt: () => new Date(), updatedAt: () => new Date() },
    enums: {},
    unique: [["id"], ["playgroundId"]],
    relations: { playground: { model: "playground", many: false, key: "playgroundId" } },
    cascade: [],
  },
  chatMessage: {
    scalars: ["id", "userId", "role", "content", "createdAt"],
    required: ["userId", "role", "content"],
    defaults: { createdAt: () => new Date() },
    enums: {},
    unique: [["id"]],
    relations: { user: { model: "user", many: false, key: "userId" } },
    cascade: [],
  },
};

class PrismaError extends Error {
  constructor(name, code, message) {
    super(message);
    this.name = name;
    if (code) this.code = code;
  }
}
const invalid = (message) => new PrismaError("PrismaClientValidationError", undefined, message);
const known = (code, message) => new PrismaError("PrismaClientKnownRequestError", code, message);

const clone = (value) => (value === undefined ? undefined : structuredClone(value));
const isPlainObject = (value) =>
  value !== null && typeof value === "object" && !(value instanceof Date) && !Array.isArray(value);

function scalarMatches(actual, condition) {
  if (condition === undefined) return true;
  if (isPlainObject(condition)) {
    for (const [op, arg] of Object.entries(condition)) {
      if (arg === undefined) continue;
      if (op === "equals" && !scalarMatches(actual, arg)) return false;
      else if (op === "not" && scalarMatches(actual, arg)) return false;
      else if (op === "in" && !arg.some((v) => scalarMatches(actual, v))) return false;
      else if (op === "notIn" && arg.some((v) => scalarMatches(actual, v))) return false;
      else if (op === "contains" && !String(actual ?? "").includes(arg)) return false;
      else if (op === "startsWith" && !String(actual ?? "").startsWith(arg)) return false;
      else if (op === "endsWith" && !String(actual ?? "").endsWith(arg)) return false;
      else if (!["equals", "not", "in", "notIn", "contains", "startsWith", "endsWith"].includes(op)) {
        throw invalid(`Unknown filter operator \`${op}\``);
      }
    }
    return true;
  }
  if (condition instanceof Date) return actual instanceof Date && actual.getTime() === condition.getTime();
  return (actual ?? null) === condition;
}

export function createFakeDb(seed = {}) {
  const tables = Object.fromEntries(Object.keys(SCHEMA).map((name) => [name, []]));
  let counter = 0;
  for (const [name, rows] of Object.entries(seed)) {
    if (!tables[name]) throw new Error(`unknown model in seed: ${name}`);
    for (const row of rows) {
      if (!row.id) throw new Error(`seed rows need an id (${name})`);
      tables[name].push(buildRow(name, row, { seeding: true }).row);
    }
  }

  function matches(model, row, where) {
    const schema = SCHEMA[model];
    for (const [key, condition] of Object.entries(where ?? {})) {
      if (condition === undefined) continue;
      if (key === "AND") {
        if (![].concat(condition).every((w) => matches(model, row, w))) return false;
      } else if (key === "OR") {
        const list = [].concat(condition);
        if (list.length && !list.some((w) => matches(model, row, w))) return false;
      } else if (key === "NOT") {
        if ([].concat(condition).some((w) => matches(model, row, w))) return false;
      } else {
        const compound = schema.unique.find((u) => u.length > 1 && u.join("_") === key);
        if (compound) {
          if (!compound.every((field) => scalarMatches(row[field], condition[field]))) return false;
        } else if (schema.scalars.includes(key)) {
          if (!scalarMatches(row[key], condition)) return false;
        } else if (schema.relations[key]) {
          if (!relationMatches(model, row, key, condition)) return false;
        } else {
          throw invalid(`Unknown argument \`${key}\` in where for model ${model}`);
        }
      }
    }
    return true;
  }

  function relationMatches(model, row, name, condition) {
    const relation = SCHEMA[model].relations[name];
    if (relation.many) {
      const children = tables[relation.model].filter((child) => child[relation.key] === row.id);
      if (condition.some && !children.some((c) => matches(relation.model, c, condition.some))) return false;
      if (condition.every && !children.every((c) => matches(relation.model, c, condition.every))) return false;
      if (condition.none && children.some((c) => matches(relation.model, c, condition.none))) return false;
      return true;
    }
    const parent = tables[relation.model].find((candidate) => candidate.id === row[relation.key]);
    if (condition.isNot) return !parent || !matches(relation.model, parent, condition.isNot);
    return Boolean(parent) && matches(relation.model, parent, condition.is ?? condition);
  }

  function assertUniqueWhere(model, where) {
    const present = Object.entries(where ?? {}).filter(([, v]) => v !== undefined);
    const usable = present.some(([key, value]) =>
      SCHEMA[model].unique.some((u) =>
        u.length > 1
          ? u.join("_") === key && isPlainObject(value) && u.every((f) => value[f] !== undefined)
          : u[0] === key,
      ),
    );
    if (!usable) {
      throw invalid(`Argument \`where\` of ${model} needs at least one of ${SCHEMA[model].unique.map((u) => u.join("_")).join(", ")} arguments.`);
    }
  }

  function loadRelation(model, row, name, args) {
    const relation = SCHEMA[model].relations[name];
    if (relation.many) {
      let rows = tables[relation.model].filter((child) => child[relation.key] === row.id);
      rows = rows.filter((child) => matches(relation.model, child, args.where));
      rows = order(rows, args.orderBy);
      if (args.take !== undefined) rows = rows.slice(0, args.take);
      return rows.map((child) => shape(relation.model, child, args));
    }
    const parent = tables[relation.model].find((candidate) => candidate.id === row[relation.key]);
    return parent ? shape(relation.model, parent, args) : null;
  }

  function shape(model, row, args = {}) {
    const schema = SCHEMA[model];
    const { select, include } = args;
    if (select && include) throw invalid("Please either use `include` or `select`, but not both at the same time.");
    const out = {};
    if (select) {
      for (const [key, value] of Object.entries(select)) {
        if (!value) continue;
        if (schema.scalars.includes(key)) out[key] = clone(row[key]);
        else if (schema.relations[key]) out[key] = loadRelation(model, row, key, value === true ? {} : value);
        else throw invalid(`Unknown field \`${key}\` for select statement on model \`${model}\``);
      }
      return out;
    }
    for (const field of schema.scalars) out[field] = clone(row[field]);
    for (const [key, value] of Object.entries(include ?? {})) {
      if (!value) continue;
      if (!schema.relations[key]) throw invalid(`Unknown field \`${key}\` for include statement on model \`${model}\``);
      out[key] = loadRelation(model, row, key, value === true ? {} : value);
    }
    return out;
  }

  function order(rows, orderBy) {
    const specs = [].concat(orderBy ?? []).flatMap((o) => Object.entries(o));
    if (!specs.length) return rows;
    return [...rows].sort((a, b) => {
      for (const [field, direction] of specs) {
        if (a[field] < b[field]) return direction === "desc" ? 1 : -1;
        if (a[field] > b[field]) return direction === "desc" ? -1 : 1;
      }
      return 0;
    });
  }

  function find(model, where) {
    return tables[model].filter((row) => matches(model, row, where));
  }

  function assertUnique(model, row, ignore) {
    for (const fields of SCHEMA[model].unique) {
      const clash = tables[model].some(
        (other) => other !== ignore && fields.every((f) => other[f] !== undefined && other[f] === row[f]),
      );
      if (clash) throw known("P2002", `Unique constraint failed on the fields: (${fields.join(",")})`);
    }
  }

  function insert(model, data) {
    const { row, nested } = buildRow(model, data, { nextId: () => `${model}-${++counter}` });
    assertUnique(model, row);
    tables[model].push(row);
    for (const { relation, items } of nested) {
      for (const item of items) insert(relation.model, { ...item, [relation.key]: row.id });
    }
    return row;
  }

  function applyUpdate(model, row, data) {
    const schema = SCHEMA[model];
    const next = { ...row };
    for (const [key, raw] of Object.entries(data ?? {})) {
      if (raw === undefined) continue;
      if (!schema.scalars.includes(key)) throw invalid(`Unknown argument \`${key}\` in data for update of ${model}`);
      if (key === "id") throw invalid("Performing an update on the path '_id' would modify the immutable field '_id'");
      const value = isPlainObject(raw) && "set" in raw ? raw.set : raw;
      checkEnum(model, key, value);
      next[key] = value;
    }
    if ("updatedAt" in schema.defaults) next.updatedAt = new Date();
    assertUnique(model, next, row);
    Object.assign(row, next);
    return row;
  }

  function remove(model, row) {
    const index = tables[model].indexOf(row);
    if (index === -1) return;
    tables[model].splice(index, 1);
    for (const name of SCHEMA[model].cascade) {
      const relation = SCHEMA[model].relations[name];
      for (const child of tables[relation.model].filter((c) => c[relation.key] === row.id)) remove(relation.model, child);
    }
  }

  const delegate = (model) => ({
    async findUnique(args = {}) {
      assertUniqueWhere(model, args.where);
      const row = find(model, args.where)[0];
      return row ? shape(model, row, args) : null;
    },
    async findUniqueOrThrow(args = {}) {
      const row = await this.findUnique(args);
      if (!row) throw known("P2025", "No record was found for a query.");
      return row;
    },
    async findFirst(args = {}) {
      let rows = order(find(model, args.where), args.orderBy);
      if (args.skip) rows = rows.slice(args.skip);
      return rows[0] ? shape(model, rows[0], args) : null;
    },
    async findMany(args = {}) {
      let rows = order(find(model, args.where), args.orderBy);
      if (args.skip) rows = rows.slice(args.skip);
      if (args.take !== undefined) rows = rows.slice(0, args.take);
      return rows.map((row) => shape(model, row, args));
    },
    async count(args = {}) {
      return find(model, args.where).length;
    },
    async create(args = {}) {
      return shape(model, insert(model, args.data), args);
    },
    async createMany(args = {}) {
      const items = [].concat(args.data ?? []);
      for (const item of items) insert(model, item);
      return { count: items.length };
    },
    async update(args = {}) {
      assertUniqueWhere(model, args.where);
      const row = find(model, args.where)[0];
      if (!row) throw known("P2025", "An operation failed because it depends on one or more records that were required but not found. Record to update not found.");
      return shape(model, applyUpdate(model, row, args.data), args);
    },
    async updateMany(args = {}) {
      const rows = find(model, args.where);
      for (const row of rows) applyUpdate(model, row, args.data);
      return { count: rows.length };
    },
    async upsert(args = {}) {
      assertUniqueWhere(model, args.where);
      const row = find(model, args.where)[0];
      if (row) return shape(model, applyUpdate(model, row, args.update), args);
      return shape(model, insert(model, args.create), args);
    },
    async delete(args = {}) {
      assertUniqueWhere(model, args.where);
      const row = find(model, args.where)[0];
      if (!row) throw known("P2025", "An operation failed because it depends on one or more records that were required but not found. Record to delete does not exist.");
      remove(model, row);
      return shape(model, row, args);
    },
    async deleteMany(args = {}) {
      const rows = find(model, args.where);
      for (const row of rows) remove(model, row);
      return { count: rows.length };
    },
  });

  const db = Object.fromEntries(Object.keys(SCHEMA).map((model) => [model, delegate(model)]));
  db.$transaction = async (work) => (typeof work === "function" ? work(db) : Promise.all(work));
  db.$connect = async () => {};
  db.$disconnect = async () => {};
  // Test-only: deep copy of every table, for "nothing changed" assertions.
  db.$snapshot = () => clone(tables);
  db.$rows = (model) => clone(tables[model]);
  return db;
}

function checkEnum(model, key, value) {
  const allowed = SCHEMA[model].enums[key];
  if (allowed && !allowed.includes(value)) {
    throw invalid(`Invalid value for argument \`${key}\`: expected one of ${allowed.join(", ")}`);
  }
}

function buildRow(model, data, { nextId, seeding = false }) {
  const schema = SCHEMA[model];
  const row = {};
  const nested = [];
  for (const [key, value] of Object.entries(data ?? {})) {
    if (value === undefined) continue;
    if (schema.scalars.includes(key)) {
      checkEnum(model, key, value);
      row[key] = value;
    } else if (schema.relations[key] && !seeding) {
      const relation = schema.relations[key];
      if (relation.many && value.create !== undefined) nested.push({ relation, items: [].concat(value.create) });
      else if (!relation.many && value.connect) row[relation.key] = value.connect.id;
      else throw invalid(`Unsupported nested write \`${key}\` on ${model}`);
    } else {
      throw invalid(`Unknown argument \`${key}\` in data for create of ${model}`);
    }
  }
  for (const [field, make] of Object.entries(schema.defaults)) if (row[field] === undefined) row[field] = make();
  for (const field of schema.required) {
    if (row[field] === undefined) throw invalid(`Argument \`${field}\` is missing.`);
  }
  for (const field of schema.scalars) if (row[field] === undefined) row[field] = null;
  if (row.id === null) row.id = nextId();
  return { row, nested };
}
