# @ilbertt/bun-sqlgen

> Types generator for your [`Bun.sql`](https://bun.sh/docs/runtime/sql) queries

You don't need an ORM to have type-safe SQL statements in your Bun application.
`@ilbertt/bun-sqlgen` is a codegen tool that validates your queries against your schema and generates their result types.
No running database is needed at codegen time, because your migrations run against an in-memory Wasm Postgres ([PGlite](https://pglite.dev/)).

## Installation

```sh
bun add @ilbertt/bun-sqlgen
```

## Quick start

1. **Migrations are the source of truth for your schema** (this is where
   `NOT NULL` lives). Put them in any folder — you point the codegen at it with
   `--migrations`:

   ```sql
   -- db/migrations/0001_init.sql
   CREATE TABLE users (
     id           bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
     email        text NOT NULL,
     display_name text
   );
   ```

2. **Wrap your client** with `withTypes`, then tag each query with its name and
   read it back at the call site:

   ```ts
   // src/queries.ts
   import { withTypes } from '@ilbertt/bun-sqlgen';
   import { SQL } from 'bun';

   const sql = withTypes(new SQL('postgres://localhost/example'));

   export async function getUser(id: number) {
     const [user] = await sql.GetUser`
       SELECT id, email, display_name FROM users WHERE id = ${id}
     `;
     return user; // typed { id: string; email: string; display_name: string | null }
   }
   ```

3. **Generate** the types:

   ```sh
   bun bun-sqlgen generate 'src/**/*.ts' --migrations db/migrations
   ```

   This writes `src/queries.gen.ts` — commit it alongside your code. With it in
   place, `user.whatever` is a compile error and `user.display_name.length` is flagged
   as possibly-null, all by plain `tsc`.

The wrapped client still exposes the untyped `` sql`...` `` escape hatch and every
real method (`sql.begin`, …). To reuse a query's row type elsewhere, import
`QueryResults` and read it by the query's name:

```ts
import type { QueryResults } from '@ilbertt/bun-sqlgen';

type User = QueryResults['GetUser']; // { id: string; email: string; display_name: string | null }
```

### Inside transactions

The client passed to a `begin`/`transaction`/`savepoint` callback is typed too, so a
named query works the same inside a transaction (and gets discovered by the codegen):

```ts
await sql.begin(async (tx) => {
  const [order] = await tx.CreateOrder`INSERT INTO orders ... RETURNING id, total`;
  await tx.savepoint(async (sp) => {
    await sp.MarkPaid`UPDATE orders SET paid = true WHERE id = ${order!.id}`;
  });
  return order; // order.total is typed
});
```

## Schema types

The generated file also describes every table and view — its columns, and the names of
its indexes and constraints:

```ts
import type { DatabaseTables } from '@ilbertt/bun-sqlgen';

type UserRow = DatabaseTables['users']['columns'];
type UserIndex = DatabaseTables['users']['indexes']; // 'users_pkey' | 'users_email_idx'
```

The same names are emitted as values, so an identifier can be reached at runtime and
still be checked — a name that doesn't exist won't compile:

```ts
import { schema } from './queries.gen.ts';

schema.users._relationName; // 'users'
schema.users._relationType; // 'table' | 'view' | 'materialized_view'
schema.users._columns.email._columnName; // 'email'
schema.users._constraints.users_pkey._constraintName; // 'users_pkey'
schema.users._columns.nope; // compile error
```

Foreign keys hang off the column they constrain, so a reference can be followed without
knowing the constraint's name first. A composite key appears on each of its columns,
paired with the column that one points at:

```ts
const fk = schema.deals._columns.user_id._foreignKeys.deals_user_id_fkey;
fk._references._relationName; // 'users'
fk._references._columnName; // 'id'
```

Every node is an object carrying its own `_…Name` rather than being the bare string, so
detail can be added later — a column's foreign keys, an index's columns — without
changing how an identifier is read.

Columns are typed like the query results are, and a result field that traces to a base
column references it (`email: IUsersColumns['email']`) rather than repeating its type.
View columns are all nullable — nothing tracks `NOT NULL` through a view definition.

`--no-schema` (or `schema: false` in `sqlgen.config.ts`) leaves the block out.

## CLI

```sh
bun bun-sqlgen generate <glob> --migrations <dir> [options]
```

Run `bun bun-sqlgen generate --help` for the full, always-current option list. The
essentials: `<glob>` is your query source files (quote it so the shell doesn't
expand it) and `--migrations` is required. Three check modes write nothing and exit
non-zero on a problem:

- **`--check-queries`** — validate SQL only: plan every named query against the
  schema and fail on any that don't (a missing column, a renamed table, a bad cast).
  No types generated, no Docker, no running database — reach for it even if you only
  want CI to guard that your raw SQL still matches the schema.
- **`--check-stale`** — fail if the committed `queries.gen.ts` is out of date.
- **`--check`** — run both; the one-flag CI default.

A fourth check guards the migrations rather than the output, so it runs on a plain
generate too and isn't folded into `--check`. Migrations apply in filename order, which
is the order you meant only while every prefix is the same width — `1, 2, 10` applies
as `1, 10, 2`. Naming the prefix turns the check on:

```ts
// sqlgen.config.ts
export default defineConfig({
  checkMigrationOrder: { prefixPattern: /^\d+/ }, // or --check-migration-order '^\d+'
});
```

It fails on a migration with no prefix, on two sharing one, and on prefixes of differing
widths; gaps are fine. Width is the whole rule, so an unnumbered scheme works on its own
terms: `/^[a-z]{4}_/`, `/^\d{14}_/`.

Commit the generated file and run `--check` in CI so an edited query can never
type-check against a stale shape. The
[`check-only` example](https://github.com/ilbertt/bun-sqlgen/tree/main/examples/check-only)
shows the validate-only lane end to end.

### Optional: compile the CLI for faster startup

On Bun 1.5 or later, you can build a native executable from the installed package:

```sh
bun compile @ilbertt/bun-sqlgen --aot-allow-code-from-disk \
  --compile-autoload-dotenv --compile-autoload-bunfig --outfile ./bun-sqlgen
./bun-sqlgen generate 'src/**/*.ts' --migrations db/migrations
```

The executable targets the machine's OS and architecture and is much larger than
the JavaScript CLI. Run it from your project directory so it can find your queries,
migrations, configuration, and any packages your config imports. Rebuild it
when you update bun-sqlgen.

## Dialects: Postgres and SQLite

bun-sqlgen defaults to Postgres but also supports **SQLite**. The query side is
identical — Bun's `SQL` speaks SQLite through its `sqlite://` adapter, so you write
the same `withTypes(new SQL(...))` client and `` sql.Name`...` `` tags:

```ts
const sql = withTypes(new SQL('sqlite://app.db'));
```

Select the engine with `--dialect sqlite` (or `dialect: 'sqlite'` in
`sqlgen.config.ts`). Build-time introspection runs against an in-memory
`bun:sqlite` database — built into Bun, nothing extra to install:

```sh
bun bun-sqlgen generate 'src/**/*.ts' --migrations db/migrations --dialect sqlite
```

Result types match what `Bun.SQL` returns at runtime: `INTEGER` / `REAL` /
`NUMERIC` / `BOOLEAN` / `BIGINT` → `number`, `TEXT` → `string`, `BLOB` →
`Uint8Array`, and `DATE` / `DATETIME` / `TIMESTAMP` → `string` (Bun returns the
stored text, not a `Date`).

**SQLite is a weaker introspection target than Postgres** — plan for these gaps:

- **Nullability is more conservative.** Per-column `NOT NULL` still comes from the
  schema, but SQLite exposes no column-origin metadata, so any query containing an
  outer join marks **every** column nullable. Recover precision with per-query
  `@notNull`.
- **Expression columns** (function calls, arithmetic, most aggregates) typically
  type as `unknown`: SQLite can't describe a result type without executing, and the
  build-time database is empty. `count(*)` and similar integer aggregates are typed;
  for the rest, set the type with a per-query `@type <col> <TsType>`.
- **No column comments.** The schema-level overrides via `COMMENT ON COLUMN` are
  Postgres-only; the per-query `@notNull`/`@nullable`/`@type` pragmas work in both
  dialects.
- **Constraint names are partial.** SQLite catalogues none, so the schema block lists
  only the ones the DDL names explicitly, and `_foreignKeys` is always empty — SQLite
  knows what a key references but not what it is called. Index names are complete.

A runnable example lives in the
[`sqlite` example](https://github.com/ilbertt/bun-sqlgen/tree/main/examples/sqlite).

## Configuration

An optional `sqlgen.config.ts` in the current directory shapes the throwaway
introspection database so it matches production. Wrap the default export in
`defineConfig` from the `/config` submodule to get type-checking and inferred
callback parameters (it's an identity function — a no-op at runtime, like Vite's):

```ts
import { citext } from '@electric-sql/pglite/contrib/citext';
import { defineConfig } from '@ilbertt/bun-sqlgen/config';

export default defineConfig({
  // PGlite extensions to load so a migration's CREATE EXTENSION can succeed.
  // Bundled contrib extensions live under '@electric-sql/pglite/contrib/*';
  // others ship as their own package (e.g. pgvector as '@electric-sql/pglite-pgvector').
  extensions: () => ({ citext }),
  // SQL run before migrations — stub functions/types the app provides out-of-band.
  prelude: `CREATE FUNCTION app_current_actor() RETURNS text
    LANGUAGE sql IMMUTABLE AS $$ SELECT 'system'::text $$;`,
  // rewrite/strip statements PGlite can't run, per migration file (CREATE INDEX
  // CONCURRENTLY can't run inside the transaction a multi-statement file applies in).
  transformMigration: ({ sql }) => sql.replace(/\bCONCURRENTLY\b/g, ''),
});
```

`defineConfig` is optional — a plain `export default { … }` still works, but you
lose the type-checking and autocompletion.

A runnable walkthrough of all three fields lives in the
[`with-config` example](https://github.com/ilbertt/bun-sqlgen/tree/main/examples/with-config).
`extensions` is Postgres-only; `prelude` and `transformMigration` apply to both
dialects, and `dialect: 'sqlite'` selects SQLite (the `--dialect` flag overrides it).

For PostgreSQL, `dbSchemas` limits exported relations to selected database namespaces:

```ts
import { defineConfig } from '@ilbertt/bun-sqlgen/config';

export default defineConfig({
  dbSchemas: ['public'],
});
```

Omitting `dbSchemas` selects all non-system schemas; `[]` selects none.
The CLI's `--db-schemas public,auth` overrides the list. Names are case-sensitive.
All migrations and query typing still use the complete database, and included
relations retain foreign keys to excluded ones. Registry keys remain bare relation
names; collisions among selected schemas keep the last schema in alphabetical order.

## Naming

A query's name is the **property you tag it with** — `` sql.GetUser`...` `` — and
becomes its `QueryResults['GetUser']` type. Names must be unique across the whole
project.

## Overrides

Nullability is a sound-leaning heuristic: base columns trace through the catalog
and outer-join widening (a `NOT NULL` column pulled through a `LEFT JOIN` becomes
nullable); expressions (functions, `CASE`, casts, aggregates) are conservatively
nullable. Override the nullability of a query's columns with leading-comment
pragmas — the sqlx `col!`/`col?` escape hatch:

```sql
/* @notNull total */
/* @nullable note */
SELECT count(*) AS total, note FROM ...
```

For a column the generator genuinely can't type — an **expression** with no base
column, like a `json_agg(...)` or a `paradedb.score(...)` — give its full TS type
with `@type <col> <TsType>`. Everything after the column name to end-of-line is the
type, verbatim (nullability included), so it wins over the catalog and the heuristic:

```sql
/* @type participants Array<{ id: string; name: string | null }> */
/* @type score number | null */
SELECT
  json_agg(json_build_object('id', p.id, 'name', p.name)) AS participants,
  paradedb.score(id) AS score,
  ...
```

The type lands verbatim in the generated `.d.ts`, which has no imports — so keep it
**self-contained**: use structural types and globals, or an inline `import('...')`
(`@type prefs import('#db/tables').Prefs`) rather than a bare imported name.

To opt a query out of generation entirely — SQL too dynamic to describe, or an
expression whose shape you'd rather type by hand — **drop the `sql.Name` tag** and
use the bare `` sql`...` `` escape hatch with your own row type. A bare tag is never
discovered, so there's nothing to skip: naming a query _is_ the opt-in.

### Column types & docs via column comments

When a TS type is a fact about a **base column** (selected across many queries), it
belongs on a `COMMENT ON COLUMN`, not repeated per query — that's the difference from
the per-query `@type` above, which is for expression columns that have no base column
to comment. The same comment carries `@notNull` / `@nullable`, and its **prose becomes
the generated field's JSDoc**:

```sql
-- a GENERATED column Postgres reports as nullable, but is always present:
COMMENT ON COLUMN app.users.created_at IS 'Derived from the id. @notNull';
-- shape a jsonb column everywhere it is selected, and document it:
COMMENT ON COLUMN app.users.prefs IS 'User preferences. @type { theme: "light" | "dark" }';
```

```ts
interface IGetUserResult {
  /** User preferences. */
  prefs: { theme: 'light' | 'dark' } | null;
}
```

Precedence is **per-query `@notNull`/`@nullable` → column comment → catalog/OID
default**. A column comment sets the column's _base_ nullability, so outer-join
widening still applies on top (a `@notNull` column pulled through a `LEFT JOIN` is
still nullable in that query). Only the `@…` tokens are read for behavior; the
rest of the comment is carried through as documentation.

## Boundaries

- **Dynamic fragments** composed at runtime (`` sql`... ${sql(cols)} ...` ``) can't
  be planned statically. The generator neutralizes what it can to keep the row
  shape and notes when it does; verify those, or drop the name to hand-type them.
- **PGlite vs real Postgres.** PGlite gives sub-second in-process regen. Its
  `describeQuery` doesn't expose `tableID`/`columnID`, so nullability comes from
  the catalog + `EXPLAIN` provenance rather than the wire protocol.
- **Params aren't type-checked** by Bun's tag (its signature is `...values:
  unknown[]`). The generated result types cover the read side.
