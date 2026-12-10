import assert from "node:assert/strict";
import test from "node:test";

import {
  parseAppearanceMode,
  readAppearanceMode,
  writeAppearanceMode,
  type AppearancePreferenceDatabase,
} from "./appearance-preference.ts";

class FakeDatabase implements AppearancePreferenceDatabase {
  value: string | null = null;
  readonly statements: { sql: string; params: readonly unknown[] }[] = [];

  async getFirstAsync<T>(sql: string, ...params: unknown[]): Promise<T | null> {
    this.statements.push({ sql, params });
    return (this.value === null ? null : { value: this.value }) as T | null;
  }

  async runAsync(sql: string, ...params: unknown[]): Promise<unknown> {
    this.statements.push({ sql, params });
    this.value = String(params[1]);
    return undefined;
  }
}

test("appearance preference defaults safely to system for absent and invalid values", () => {
  assert.equal(parseAppearanceMode(undefined), "system");
  assert.equal(parseAppearanceMode("sepia"), "system");
  assert.equal(parseAppearanceMode("light"), "light");
  assert.equal(parseAppearanceMode("dark"), "dark");
});

test("appearance preference persists in host metadata and can be restored", async () => {
  const database = new FakeDatabase();

  await writeAppearanceMode(database, "dark");

  assert.equal(await readAppearanceMode(database), "dark");
  assert.match(database.statements[0]!.sql, /INSERT INTO app_metadata/);
  assert.deepEqual(database.statements[0]!.params, ["host.appearance-mode.v1", "dark"]);
  assert.match(database.statements[1]!.sql, /SELECT value FROM app_metadata/);
});
