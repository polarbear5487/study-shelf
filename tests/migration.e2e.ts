import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { legacySampleLibrary } from "../src/samples";
import {
  collections,
  legacyCollections,
  type LegacyLibrary,
  type Library,
} from "../src/model";

// A blank, same-origin page installs the real v1 schema before any v2 module
// runs. The route is intercepted in the test context, also on GitHub Pages.
async function installV1(page: Page, source: LegacyLibrary) {
  await page.route("**/__legacy_fixture", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>v1</title>",
    }),
  );
  await page.goto("./__legacy_fixture");
  await page.evaluate(
    (data) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("StudyShelf-v1", 1);
        request.onerror = () => reject(request.error);
        request.onupgradeneeded = () => {
          const db = request.result;
          db.createObjectStore("meta").put(37, "revision");
          for (const [table, items] of Object.entries(data)) {
            const store = db.createObjectStore(table, { keyPath: "id" });
            for (const row of items) store.add(row);
          }
        };
        request.onsuccess = () => {
          // Keep a v1 connection open to check that upgrades wait for other tabs.
          const db = request.result;
          window.addEventListener("release-legacy", () => db.close(), {
            once: true,
          });
          resolve();
        };
      }),
    source,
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
  await installV1(legacy, source);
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
  expect(saved.version).toBe(2);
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
