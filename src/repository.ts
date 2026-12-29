import { openDB } from "idb";
import { collections, emptyLibrary, type Library } from "./model";

export interface Snapshot {
  data: Library;
  revision: number;
}
export interface Repository {
  load(): Promise<Snapshot | null>;
  save(base: Snapshot | null, next: Library): Promise<Snapshot>;
}

export class IndexedRepository implements Repository {
  private db = openDB("StudyShelf-v1", 1, {
    upgrade(db) {
      for (const k of collections) db.createObjectStore(k, { keyPath: "id" });
      db.createObjectStore("meta");
    },
  });
  async load() {
    const tx = (await this.db).transaction([...collections, "meta"]);
    const revision = await tx.objectStore("meta").get("revision");
    if (!revision) return null;
    const data = emptyLibrary();
    await Promise.all(
      collections.map(async (k) => {
        Object.assign(data, { [k]: await tx.objectStore(k).getAll() });
      }),
    );
    await tx.done;
    return { data, revision };
  }
  async save(base: Snapshot | null, data: Library) {
    const tx = (await this.db).transaction(
      [...collections, "meta"],
      "readwrite",
    );
    const meta = tx.objectStore("meta");
    const revision = (base?.revision ?? 0) + 1;
    if (((await meta.get("revision")) ?? 0) !== revision - 1) {
      throw Error("其他分頁已更新資料。請先複製未儲存的內容，再重新整理。");
    }
    const pending: Promise<unknown>[] = [];
    for (const k of collections) {
      if (base?.data[k] === data[k]) continue;
      const store = tx.objectStore(k);
      const old = new Map<string, unknown>(
        base?.data[k].map((x) => [x.id, x] as const),
      );
      for (const x of data[k]) {
        if (x !== old.get(x.id)) pending.push(store.put(x));
        old.delete(x.id);
      }
      for (const id of old.keys()) pending.push(store.delete(id));
    }
    await Promise.all([...pending, meta.put(revision, "revision"), tx.done]);
    return { data, revision };
  }
}
