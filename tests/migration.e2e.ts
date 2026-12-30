import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { legacySampleLibrary } from "../src/samples";
import {
  collections,
  legacyCollections,
  migrateLegacy,
  type LegacyLibrary,
  type Library,
} from "../src/model";

// A blank, same-origin page installs an older schema before the current app
// runs. The route is intercepted in the test context, also on GitHub Pages.
type PackLibrary = Omit<
  Library,
  "learningPaths" | "pathNodes" | "nodeProgress"
>;
async function installOlderVersion(
  page: Page,
  source: LegacyLibrary | PackLibrary,
  backup?: LegacyLibrary,
) {
  await page.route("**/__legacy_fixture", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>v1</title>",
    }),
  );
  await page.goto("./__legacy_fixture");
  await page.evaluate(
    ({ data, backup }) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("StudyShelf-v1", backup ? 2 : 1);
        request.onerror = () => reject(request.error);
        request.onupgradeneeded = () => {
          const db = request.result;
          const meta = db.createObjectStore("meta");
          meta.put(37, "revision");
          if (backup) {
            meta.put("2026-01-01T00:00:00.000Z", "backupCreatedAt");
            const store = db.createObjectStore("prePackBackup");
            for (const [table, items] of Object.entries(backup))
              for (const item of items) store.add(item, [table, item.id]);
          }
          for (const [table, items] of Object.entries(data)) {
            const store = db.createObjectStore(table, { keyPath: "id" });
            for (const row of items) store.add(row);
          }
        };
        request.onsuccess = () => {
          // Keep a v1 connection open to check that upgrades wait for other tabs.
          const db = request.result;
          if (backup) db.close();
          window.addEventListener("release-legacy", () => db.close(), {
            once: true,
          });
          resolve();
        };
      }),
    { data: source, backup },
  );
}

const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
async function download<T>(p: Page, name: string) {
  const event = p.waitForEvent("download");
  await button(p, name).click();
  const file = await event;
  return JSON.parse(await readFile(await file.path(), "utf8")) as {
    version: number;
    exportedAt: string;
    data: T;
  };
}
const sorted = (a: { id: string }, b: { id: string }) =>
  a.id.localeCompare(b.id);

test("v1 waits for other tabs, snapshots all seven tables before migration, and upgrades only once", async ({
  page,
  context,
}) => {
  const source = legacySampleLibrary();
  // Non-default fields expose silent reseeding, metadata loss, and truncation.
  source.notes[0].content +=
    "\n\n![附圖](data:image/png;base64,AAABBCC=)\n\n$42$";
  source.notes[0].tags.push("原始標籤");
  source.questions[0].source = "考古題";
  source.answerHistory.push({
    id: "mine",
    questionId: source.questions[0].id,
    userAnswer: "test",
    answeredAt: new Date().toISOString(),
    isCorrect: false,
  });
  source.examRecords.push({
    id: "exam",
    subjectId: source.subjects[0].id,
    school: "大學",
    year: 2025,
    title: "測試",
    status: "wrong",
    note: "保留",
  });
  source.inboxItems.push({
    id: "inbox",
    subjectId: source.subjects[0].id,
    rawContent: "我的草稿",
    createdAt: new Date().toISOString(),
  });
  const legacy = await context.newPage();
  await installOlderVersion(legacy, source);
  await page.goto("./");
  await expect(page.getByText(/舊版分頁/)).toBeVisible();
  await legacy.evaluate(() =>
    window.dispatchEvent(new Event("release-legacy")),
  );
  await legacy.close();
  await button(page, "備份與還原").click();
  const old = await download<LegacyLibrary>(page, "下載升級前自動備份");
  const saved = await download<Library>(page, "匯出 JSON 備份");
  expect(old.version).toBe(1);
  expect(saved.version).toBe(3);
  expect(saved.data.learningPaths).toHaveLength(1);
  expect(saved.data.pathNodes).toHaveLength(2);
  expect(Object.keys(old.data).sort()).toEqual([...legacyCollections].sort());
  for (const table of legacyCollections) {
    const original = source[table].sort(sorted);
    expect(old.data[table].sort(sorted)).toEqual(original);
    expect(saved.data[table].sort(sorted)).toMatchObject(original);
  }
  expect(saved.data.subjects).toHaveLength(6);
  expect(saved.data.notes).toHaveLength(27);
  expect(saved.data.questions).toHaveLength(51);
  expect(saved.data.packs).toHaveLength(24);
  for (const row of [...saved.data.notes, ...saved.data.questions]) {
    expect(saved.data.packs.find((p) => p.id === row.packId)).toMatchObject({
      type: "question" in row ? "quiz" : "note",
      subjectId: row.subjectId,
      chapterId: row.chapterId,
    });
  }
  await page.reload();
  await button(page, "備份與還原").click();
  const again = await download<Library>(page, "匯出 JSON 備份");
  const sameBackup = await download<LegacyLibrary>(page, "下載升級前自動備份");
  expect(sameBackup.exportedAt).toEqual(old.exportedAt);
  for (const table of legacyCollections)
    expect(sameBackup.data[table].sort(sorted)).toEqual(source[table]);
  for (const table of collections)
    expect(again.data[table].sort(sorted)).toEqual(
      saved.data[table].sort(sorted),
    );
});

test("v2 adds the sample path once, preserves all records and the original v1 snapshot, and restores a v2 file without reseeding", async ({
  page,
}) => {
  const original = legacySampleLibrary();
  const {
    learningPaths: _paths,
    pathNodes: _nodes,
    nodeProgress: _progress,
    ...data
  } = migrateLegacy(original);
  data.notes[0].content += "\n新筆記內容";
  data.questions[0].tags = ["保留標籤"];
  data.answerHistory[0].sessionId = "session-old";
  data.packs[0].description = "個人修改";
  await installOlderVersion(page, data, original);
  await page.goto("./");
  await button(page, "備份與還原").click();
  const saved = await download<Library>(page, "匯出 JSON 備份");
  const backup = await download<LegacyLibrary>(page, "下載升級前自動備份");
  expect(saved.version).toBe(3);
  expect(saved.data.learningPaths.map((p) => p.name)).toEqual(["資料結構入門"]);
  expect(
    saved.data.pathNodes.sort((a, b) => a.order - b.order).map((n) => n.status),
  ).toEqual(["available", "locked"]);
  expect(saved.data.nodeProgress).toEqual([]);
  for (const table of Object.keys(data) as (keyof PackLibrary)[])
    expect(saved.data[table].sort(sorted)).toEqual(data[table].sort(sorted));
  expect(backup.exportedAt).toBe("2026-01-01T00:00:00.000Z");
  for (const table of legacyCollections)
    expect(backup.data[table].sort(sorted)).toEqual(
      original[table].sort(sorted),
    );

  await page.reload();
  await button(page, "備份與還原").click();
  const reloaded = await download<Library>(page, "匯出 JSON 備份");
  expect(reloaded.data.learningPaths).toEqual(saved.data.learningPaths);
  expect(reloaded.data.pathNodes.sort(sorted)).toEqual(
    saved.data.pathNodes.sort(sorted),
  );
  await page.locator("dialog input[type=file]").setInputFiles({
    name: "v2.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({ version: 2, exportedAt: saved.exportedAt, data }),
    ),
  });
  await expect(page.locator(".backupPreview")).toContainText(
    "舊版備份未包含學習路徑",
  );
  await page.getByRole("checkbox").check();
  await button(page, "確認還原").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.reload();
  await button(page, "備份與還原").click();
  const restored = await download<Library>(page, "匯出 JSON 備份");
  expect(restored.data.learningPaths).toEqual([]);
  expect(restored.data.pathNodes).toEqual([]);
  expect(restored.data.nodeProgress).toEqual([]);
  for (const table of Object.keys(data) as (keyof PackLibrary)[])
    expect(restored.data[table].sort(sorted)).toEqual(data[table]);
  const old = await download<LegacyLibrary>(page, "下載升級前自動備份");
  for (const table of legacyCollections)
    expect(old.data[table].sort(sorted)).toEqual(original[table]);
});
