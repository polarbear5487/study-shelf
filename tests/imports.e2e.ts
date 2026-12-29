import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { parseBackup } from "../src/model";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const field = (page: Page, name: string) =>
  page.getByRole("dialog").getByLabel(name, { exact: true });

async function library(page: Page) {
  await button(page, "備份與還原").click();
  const download = page.waitForEvent("download");
  await button(page, "匯出 JSON 備份").click();
  const path = await (await download).path();
  const { data } = parseBackup(await readFile(path, "utf8"));
  await button(page, "關閉").click();
  return data;
}

test.use({ timezoneId: "Asia/Taipei", viewport: { width: 360, height: 740 } });
test.beforeEach(async ({ page }) => {
  // UTC is still the 29th, while the user's local calendar day is the 30th.
  await page.clock.setFixedTime(new Date("2026-12-29T20:00:00.000Z"));
});

test("同日兩次匯入各自建立測驗包，預覽換頁不會截斷整批題目", async ({
  page,
}) => {
  await page.goto("./#/subject/demo-0/quiz");
  const base = "2026-12-30 匯入的測驗";
  const titles = [base, base + "（2）"];
  for (const [index, title] of titles.entries()) {
    await button(page, "匯入測驗").first().click();
    await expect(field(page, "包名稱")).toHaveValue(title);
    if (index === 0) {
      const quiz = Array.from(
        { length: 11 },
        (_, i) => "Q: 批次匯入第 " + (i + 1) + " 題\nANSWER: " + (i + 1),
      ).join("\n---\n");
      await field(page, "測驗內容").fill(quiz);
      await field(page, "來源").selectOption("手動");
      await button(page, "預覽解析").click();
      await expect(page.locator(".parsed")).toHaveCount(10);
      await button(page, "下一頁").first().click();
      await expect(page.locator(".parsed")).toHaveCount(1);
      await expect(page.locator(".parsed")).toContainText("第 11 題");
      await button(page, "確認匯入 11 題").click();
    } else {
      await button(page, "載入 5 題範例").click();
      await button(page, "預覽解析").click();
      await button(page, "確認匯入 5 題").click();
    }
    await expect(page.getByText(title, { exact: true })).toBeVisible();
  }
  await page.reload();
  await expect(page.getByText(titles[1], { exact: true })).toBeVisible();
  await expect(page.getByText("批次匯入第 1 題", { exact: true })).toHaveCount(
    0,
  );
  const data = await library(page);
  for (const [index, title] of titles.entries()) {
    const packs = data.packs.filter((p) => p.name === title);
    expect(packs).toHaveLength(1);
    const pack = packs[0];
    expect(pack).toMatchObject({
      type: "quiz",
      subjectId: "demo-0",
      source: index === 0 ? "手動" : "AI生成",
      visibility: "private",
      shareCode: null,
    });
    const items = data.questions.filter((q) => q.packId === pack.id);
    expect(items).toHaveLength(index === 0 ? 11 : 5);
    expect(
      items.every(
        (q) => q.chapterId === pack.chapterId && q.subjectId === pack.subjectId,
      ),
    ).toBe(true);
  }
});

test("手寫筆記可歸入匯入包、編輯移至新章節與新包，並可取消分包", async ({
  page,
}) => {
  const route = "./#/subject/demo-0/notes";
  await page.goto(route);
  await button(page, "匯入筆記").first().click();
  await field(page, "章節").selectOption("");
  await expect(field(page, "包名稱")).toHaveValue("2026-12-30 匯入的筆記");
  await field(page, "包名稱").fill("考前重點");
  await field(page, "來源").selectOption("考古題");
  await button(page, "＋ 說明").click();
  await field(page, "包說明").fill("近五年常考觀念");
  await field(page, "Markdown 內容").fill("# 匯入摘要\n\n初稿");
  await button(page, "預覽筆記").click();
  await expect(page.locator(".editorPackSummary")).toContainText(
    "近五年常考觀念",
  );
  await button(page, "確認匯入").click();
  await expect(page.locator(".paper h1")).toHaveText("匯入摘要");

  await page.goto(route);
  await button(page, "新增筆記").first().click();
  await field(page, "章節").selectOption("");
  await field(page, "筆記包").selectOption({ label: "考前重點" });
  await field(page, "Markdown 內容").fill("# 親寫摘要\n\n學習心得");
  await button(page, "儲存筆記").click();
  await expect(page.locator(".paper h1")).toHaveText("親寫摘要");
  await page.reload();
  const before = await library(page);
  const imported = before.packs.find((p) => p.name === "考前重點")!;
  expect(imported).toMatchObject({
    type: "note",
    source: "考古題",
    description: "近五年常考觀念",
    chapterId: null,
  });
  expect(before.notes.filter((n) => n.packId === imported.id)).toHaveLength(2);

  await button(page, "編輯筆記").click();
  await expect(field(page, "筆記包")).toHaveValue(imported.id);
  await field(page, "章節").selectOption("+");
  await expect(field(page, "筆記包")).toHaveValue("");
  await field(page, "新章節名稱").fill("總複習");
  await field(page, "筆記包").selectOption("+");
  await field(page, "包名稱").fill("手寫整理");
  await button(page, "儲存筆記").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const moved = await library(page);
  const chapter = moved.chapters.find((c) => c.name === "總複習")!;
  const manual = moved.packs.find((p) => p.name === "手寫整理")!;
  expect(manual).toMatchObject({
    type: "note",
    source: "手動",
    chapterId: chapter.id,
  });
  expect(moved.notes.find((n) => n.title === "親寫摘要")).toMatchObject({
    packId: manual.id,
    chapterId: chapter.id,
  });
  expect(moved.notes.find((n) => n.title === "匯入摘要")).toMatchObject({
    packId: imported.id,
    chapterId: null,
  });

  await button(page, "編輯筆記").click();
  await field(page, "筆記包").selectOption("");
  await button(page, "儲存筆記").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(
    (await library(page)).notes.find((n) => n.title === "親寫摘要"),
  ).toMatchObject({ packId: null, chapterId: chapter.id });
});
