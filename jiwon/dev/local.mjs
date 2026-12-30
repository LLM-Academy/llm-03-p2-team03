// 내 컴퓨터 시험 준비: SQLite 저장소와 앱 파일에서 읽은 이름 사전
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { sqliteStore } from "./store-sqlite.mjs";
import { buildCatalog } from "../supabase/functions/_shared/catalog.js";

export const APP = resolve(dirname(fileURLToPath(import.meta.url)), "../../yujin/mvp");
export const SHARED = "../supabase/functions/_shared/";

export async function localCatalog() {
  const read = async (p) => JSON.parse(await readFile(`${APP}/${p}`, "utf8"));
  return buildCatalog(await read("assets/sample.json"), await read("mobile/extra.json"));
}
export async function openLocal(file) {
  const store = sqliteStore(file); await store.init();
  return { store, catalog: await localCatalog() };
}
