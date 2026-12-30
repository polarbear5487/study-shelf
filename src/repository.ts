import { openDB, unwrap, type IDBPDatabase } from "idb";
import { addSamplePath } from "./samples";
import {
  collections,
  legacyCollections,
  migrateLegacy,
  now,
  type LegacyLibrary,
  type Library,
} from "./model";

export interface Snapshot {
  data: Library;
  revision: number;
}
export interface Repository {
  load(): Promise<Snapshot | null>;
  save(base: Snapshot | null, next: Library): Promise<Snapshot>;
  hasMigrationBackup(): Promise<boolean>;
  migrationBackup(): Promise<string | null>;
}

const BACKUP_STORE = "prePackBackup";
const BACKUP_TIME = "backupCreatedAt";
const PENDING = "needsPackMigration";
const PENDING_PATHS = "needsPathMigration";
const pathTables = ["learningPaths", "pathNodes", "nodeProgress"] as const;

// Copy each old record as-is, including image data, before touching the live
// rows. A single serialized library could exceed the browser's per-value limit.
// The versionchange transaction commits both the snapshot and its marker, or
// neither. Ordinary saves and JSON restores never touch this backup store.
function snapshotV1(tx: IDBTransaction) {
  const destination = tx.objectStore(BACKUP_STORE);
  const meta = tx.objectStore("meta");
  meta.put(now(), BACKUP_TIME);
  meta.put(true, PENDING);
  for (const table of legacyCollections) {
    const request = tx.objectStore(table).openCursor();
    request.onsuccess = () => {
      const row = request.result;
      if (!row) return;
      destination.add(row.value, [table, row.primaryKey]);
      row.continue();
    };
  }
}

export class IndexedRepository implements Repository {
  private db: Promise<IDBPDatabase>;
  constructor(onBlocked?: () => void) {
    // Keep the existing database name. A different name would strand v1 data.
    this.db = openDB("StudyShelf-v1", 3, {
      upgrade(db, oldVersion, _next, tx) {
        if (oldVersion === 0) {
          for (const table of legacyCollections)
            db.createObjectStore(table, { keyPath: "id" });
          db.createObjectStore("meta");
        }
        if (oldVersion < 2) {
          db.createObjectStore("packs", { keyPath: "id" });
          db.createObjectStore(BACKUP_STORE);
        }
        if (oldVersion === 1) snapshotV1(unwrap(tx));
        for (const table of pathTables)
          db.createObjectStore(table, { keyPath: "id" });
        if (oldVersion === 2)
          unwrap(tx).objectStore("meta").put(true, PENDING_PATHS);
      },
      blocked() {
        onBlocked?.();
      },
      blocking(_current, _next, event) {
        (event.target as IDBDatabase).close();
      },
    });
  }

  async hasMigrationBackup() {
    return Boolean(await (await this.db).get("meta", BACKUP_TIME));
  }

  async migrationBackup() {
    const tx = (await this.db).transaction([BACKUP_STORE, "meta"]);
    const exportedAt = await tx.objectStore("meta").get(BACKUP_TIME);
    if (!exportedAt) return null;
    const store = tx.objectStore(BACKUP_STORE);
    const entries = await Promise.all(
      legacyCollections.map(async (table) => {
        // The second key component is always a string, which sorts before [].
        const range = IDBKeyRange.bound([table], [table, []]);
        return [table, await store.getAll(range)] as const;
      }),
    );
    await tx.done;
    return JSON.stringify({
      version: 1,
      exportedAt,
      data: Object.fromEntries(entries),
    });
  }

  async load(): Promise<Snapshot | null> {
    // Exclusive across tabs: re-check the migration marker inside this
    // transaction and clear it only when every transformed row is committed.
    // A page closed mid-upgrade safely retries from the untouched originals.
    const tx = (await this.db).transaction(
      [...collections, "meta"],
      "readwrite",
    );
    const meta = tx.objectStore("meta");
    const [revision, pending, pendingPaths, entries] = await Promise.all([
      meta.get("revision"),
      meta.get(PENDING),
      meta.get(PENDING_PATHS),
      Promise.all(
        collections.map(
          async (table) =>
            [table, await tx.objectStore(table).getAll()] as const,
        ),
      ),
    ]);
    const records = Object.fromEntries(entries);
    if (!pending && !pendingPaths) {
      await tx.done;
      if (!revision) {
        if (entries.some(([, rows]) => rows.length))
          throw Error("本機資料版本遺失，已停止寫入。");
        return null;
      }
      return { data: records as Library, revision };
    }
    // Never seed a nonempty database, even if v1 was interrupted before it
    // recorded the revision. A genuinely new, empty v1 install may be seeded.
    if (!revision) {
      if (!entries.some(([, rows]) => rows.length)) {
        await Promise.all([
          meta.delete(PENDING),
          meta.delete(PENDING_PATHS),
          tx.done,
        ]);
        return null;
      }
      if (!pending) throw Error("本機資料版本遺失，已停止寫入。");
    }
    const data = pending
      ? migrateLegacy(records as LegacyLibrary)
      : (records as Library);
    addSamplePath(data);
    // A regular v2 upgrade is additive. Leave the existing eight stores, the
    // v1 snapshot and its metadata untouched, even when a sample path is added.
    const next = pending ? (revision ?? 0) + 1 : revision;
    const writes: Promise<unknown>[] = [];
    try {
      for (const table of pending ? collections : pathTables) {
        const store = tx.objectStore(table);
        for (const row of data[table]) writes.push(store.put(row));
      }
      if (pending)
        writes.push(meta.put(next, "revision"), meta.delete(PENDING));
      if (pendingPaths) writes.push(meta.delete(PENDING_PATHS));
      await Promise.all([...writes, tx.done]);
    } catch (error) {
      try {
        tx.abort();
      } catch {
        /* IDB already aborted on the failed request. */
      }
      await Promise.allSettled([...writes, tx.done]);
      throw error;
    }
    return { data, revision: next };
  }

  async save(base: Snapshot | null, data: Library) {
    const tx = (await this.db).transaction(
      [...collections, "meta"],
      "readwrite",
    );
    const meta = tx.objectStore("meta");
    const revision = (base?.revision ?? 0) + 1;
    const [pendingMigration, pendingPaths, current] = await Promise.all([
      meta.get(PENDING),
      meta.get(PENDING_PATHS),
      meta.get("revision"),
    ]);
    if (pendingMigration || pendingPaths || (current ?? 0) !== revision - 1) {
      throw Error("其他分頁已更新資料。請先複製未儲存的內容，再重新整理。");
    }
    const pending: Promise<unknown>[] = [];
    try {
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
      pending.push(meta.put(revision, "revision"));
      await Promise.all([...pending, tx.done]);
    } catch (error) {
      try {
        tx.abort();
      } catch {
        /* IDB already aborted on the failed request. */
      }
      await Promise.allSettled([...pending, tx.done]);
      throw error;
    }
    return { data, revision };
  }
}
