# Changelog

All notable changes to this project are documented in this file.

## [0.7.1] - 2026-12-17

### 🐛 Bug Fixes

- _(release)_ Reject a non-increasing version (#55)

## [0.7.0] - 2026-10-14

### 🚀 Features

- [**breaking**] Allow filtering generated PostgreSQL schema exports (#50)

### 📚 Documentation

- _(examples)_ Demonstrate all check flags (#47)

### ⚙️ Miscellaneous Tasks

- Read Bun version from package.json (#46)

## [0.6.3] - 2026-10-01

### 🚜 Refactor

- _(examples)_ Pass a literal connection string to new SQL (#41)
- _(examples)_ Keep basic minimal, move the rest to advanced (#40)
- _(examples)_ Rename simple to basic (#42)

### 📦 Build & Dependencies

- Upgrade to bun 1.4.2 (#38)

### ⚙️ Miscellaneous Tasks

- Remove CLAUDE.md symlink and clarify PR guidance (#43)

## [0.6.2] - 2026-09-02

### 🐛 Bug Fixes

- Layer the base column's comment into a view's schema entry (#36)
- Layer a view's column comment over the base column's (#35)

## [0.6.1] - 2026-09-02

### 🐛 Bug Fixes

- Apply a view's own column comments to queries selecting through it (#32)

## [0.6.0] - 2026-09-01

### 🚀 Features

- Check that migrations are ordered (#30)

## [0.5.1] - 2026-08-20

### 📦 Build & Dependencies

- Upgrade to bun 1.4 (#27)

## [0.5.0] - 2026-08-20

### 🚀 Features

- Emit the schema in the generated module (#22)
- [**breaking**] Emit the generated module as queries.gen.ts (#24)

### 📦 Build & Dependencies

- Bump pglite to 0.5.5 (#25)

### ⚙️ Miscellaneous Tasks

- Fix editor settings for typescript v7 (#21)

## [0.4.0] - 2026-07-09

### 📦 Build & Dependencies

- Update dependencies (#19)
- [**breaking**] Bump TypeScript to v7 (#18)

## [0.3.1] - 2026-06-28

### 🚜 Refactor

- Move release scripts into @repo/internal-scripts package (#15)

### ⚙️ Miscellaneous Tasks

- Update dependencies (#16)

## [0.3.0] - 2026-06-26

### 🚀 Features

- Let withTypes take the query registry explicitly (#13)

## [0.2.1] - 2026-06-25

### 🐛 Bug Fixes

- Deterministic, portable codegen output (#11)

## [0.2.0] - 2026-06-24

### 🚀 Features

- Add defineConfig helper and /config submodule (#8)

### 🐛 Bug Fixes

- _(cli)_ Print neutralized-query notice to stdout (#6)

### 📚 Documentation

- Minor improvements (#9)

## [0.1.1] - 2026-06-23

### 📚 Documentation

- Update readme

## [0.1.0] - 2026-06-23

Initial release, with support for PostgreSQL and SQLite.
