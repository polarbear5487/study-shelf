import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { parseBackup } from "../src/model";

const btn = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const card = (p: Page, name: string) =>
  p.locator(".packCard").filter({ hasText: name });
async function menu(p: Page, pack: string, item: string) {
  await card(p, pack).locator(".packActions button.icon").click();
  await btn(p, item).click();
}
async function snapshot(p: Page) {
  await btn(p, "備份與還原").click();
  const download = p.waitForEvent("download");
  await btn(p, "匯出 JSON 備份").click();
  const data = parseBackup(
    await readFile(await (await download).path(), "utf8"),
  ).data;
  await btn(p, "關閉").click();
  return data;
}
test("整包重新命名、移動、匯出、封存還原及單次確認刪除", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 360, height: 780 });
  await p.goto("./#/subject/demo-0/quiz");
  const initial = await snapshot(p);
  const name = "考前集合";
  await menu(p, "基礎概念測驗", "重新命名");
  await p.getByLabel("包名稱").fill(name);
  await btn(p, "儲存變更").click();
  await menu(p, name, "移動章節");
  await p.getByLabel("目標章節").selectOption("+");
  await p.getByLabel("新章節名稱").fill("考前總複習");
  await btn(p, "確認移動").click();
  await expect(card(p, name)).toContainText("考前總複習");
  const json = p.waitForEvent("download");
  await menu(p, name, "匯出 JSON");
  const data = JSON.parse(await readFile(await (await json).path(), "utf8"));
  expect(data.items).toHaveLength(2);
  expect(data.pack.name).toBe(name);
  expect(data.answerHistory).toBeUndefined();
  expect(data.chapter).toBe("考前總複習");
  for (const i of data.items) expect(i.chapterId).toBe(data.pack.chapterId);
  const md = p.waitForEvent("download");
  await menu(p, name, "匯出 Markdown");
  const markdown = await readFile(await (await md).path(), "utf8");
  expect(markdown).toContain(name);
  expect(markdown).toContain("**答案**");
  expect(markdown).toContain("**解析**");
  await menu(p, name, "封存");
  await expect(card(p, name)).toHaveCount(0);
  await p.reload();
  await expect(p.locator(".packOpen")).toHaveCount(1);
  await btn(p, "已封存").click();
  await menu(p, name, "取消封存");
  await expect(card(p, name)).toHaveCount(0);
  await btn(p, "測驗包").click();
  await menu(p, name, "刪除整包");
  await expect(p.getByRole("dialog")).toHaveCount(1);
  await btn(p, "確認刪除").click();
  await expect(card(p, name)).toHaveCount(0);
  const after = await snapshot(p);
  expect(after.packs.length).toBe(initial.packs.length - 1);
  expect(after.questions.length).toBe(initial.questions.length - 2);
  expect(after.answerHistory.length).toBe(initial.answerHistory.length - 2);
  expect(after.notes.length).toBe(initial.notes.length);
});

test("章節可摺疊，搜尋與答錯篩選深入包中，單題練習更新待複習", async ({
  page: p,
}) => {
  await p.goto("./#/subject/demo-0/quiz");
  const group = p.locator(".chapterTitle button[aria-expanded]").first();
  const pack = card(p, "基礎概念測驗");
  await expect(pack).toContainText("已答 2 題中答對 50%");
  await expect(pack.locator("time")).toHaveText(/最近練習 .*\d\d:\d\d/);
  await group.click();
  await expect(p.locator(".packOpen")).toHaveCount(1);
  await group.click();
  await expect(p.locator(".packOpen")).toHaveCount(2);
  await p.getByLabel("區內搜尋").fill("二元搜尋樹");
  await expect(p.locator(".packOpen")).toHaveCount(1);
  await btn(p, "答錯").click();
  await p.locator(".packOpen").click();
  await expect(p.locator(".entry")).toHaveCount(1);
  await p.locator(".entry .rowMain").click();
  await expect(p.getByRole("dialog")).toHaveCount(0);
  const preview = p.locator(".questionPreview");
  await expect(preview).toContainText("後序");
  await expect(preview.locator(".solution")).toHaveCount(0);
  await btn(p, "顯示答案").click();
  await expect(preview).toContainText("正確答案");
  await expect(preview).toContainText("中序走訪會得到遞增序列");
  await btn(p, "隱藏答案").click();
  await expect(preview.locator(".solution")).toHaveCount(0);
  await btn(p, "顯示答案").click();
  await p.locator(".entry .rowMain").click();
  await p.locator(".entry .rowMain").click();
  await expect(btn(p, "顯示答案")).toBeVisible();
  await expect(preview.locator(".solution")).toHaveCount(0);
  await btn(p, "練習這題").click();
  await expect(p.locator(".prompt")).toContainText("二元搜尋樹");
  await btn(p, "關閉").click();
  await p.locator("button.summaryCell").click();
  await p.locator(".option").first().click();
  await btn(p, "送出答案").click();
  await expect(p.locator(".solution h3")).toContainText("答對了");
  await btn(p, "關閉").click();
  await expect(p.locator(".entry")).toHaveCount(0);
  await expect(p.locator(".summaryCell").last()).toContainText("0題");
  await btn(p, "清除篩選").click();
  await expect(p.locator(".entry")).toHaveCount(2);
  await p.goto("./#/subject/demo-0/quiz");
  await expect(pack).toContainText("已答 2 題中答對 100%");
});

test("匯入後依包名、章節、標籤、題目原文搜尋，預覽與重載不改寫資料", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 320, height: 740 });
  const url = "./#/subject/demo-0/quiz";
  await p.goto(url);
  await btn(p, "匯入測驗").click();
  await p.getByLabel("包名稱").fill("期末模考 B 卷");
  await p.getByLabel("章節", { exact: true }).selectOption("+");
  await p.getByLabel("新章節名稱").fill("記憶體管理");
  const prompt = "哪一種資料結構採用先進先出（FIFO）？";
  await btn(p, "載入 5 題範例").click();
  await btn(p, "預覽解析").click();
  await btn(p, "確認匯入 5 題").click();
  const pack = card(p, "期末模考 B 卷");
  await expect(pack).toContainText("尚未練習");
  await pack.locator("a").click();
  await btn(p, "批次操作").click();
  await p.locator(".entry input").first().check();
  await btn(p, "加標籤").click();
  await p.getByRole("dialog").getByLabel("標籤").fill("週考");
  await btn(p, "加入標籤").click();
  await expect(p.locator(".entry").first()).toContainText("#週考");
  await p.goto(url);
  await p.reload();
  const before = await snapshot(p);
  const search = p.getByLabel("區內搜尋");
  for (const [query, result] of [
    ["模考Ｂ", "包名符合"],
    ["記憶體管理", "章節符合"],
    ["#週考", "命中 1 題"],
    ["資料結構", "命中 2 題"],
    ["Q: 哪一種 資料結構採用先進先出(fifo)?", "命中 1 題"],
    [prompt, "命中 1 題"],
  ]) {
    await search.fill(query);
    await expect(pack.locator(".matches")).toHaveText(result);
    await expect(p.locator(".packOpen")).toHaveCount(1);
  }
  await pack.locator("a").click();
  await expect(p.locator(".entry")).toHaveCount(1);
  await expect(p.locator(".rowText strong")).toHaveText(prompt);
  await p.locator(".rowMain").click();
  await expect(btn(p, "顯示答案")).toBeVisible();
  await expect(p.locator(".questionPreview")).not.toContainText("正確答案");
  await btn(p, "顯示答案").click();
  await expect(p.locator(".questionPreview")).toContainText(
    "佇列從尾端加入元素",
  );
  await p.reload();
  await expect(search).toHaveValue(prompt);
  await expect(p.locator(".entry")).toHaveCount(1);
  expect(await snapshot(p)).toEqual(before);
});

test("內頁導覽跟隨科目與包的內容，只有批次操作提供勾選", async ({
  page: p,
}) => {
  const active = p.locator('nav a[aria-current="page"]');
  await p.goto("./#/subject/demo-0/notes");
  await expect(active).toHaveText("所有筆記");
  await p.locator(".packOpen").first().click();
  await expect(active).toHaveText("所有筆記");
  await p.goto("./#/subject/demo-0/quiz");
  await expect(active).toHaveText("測驗題庫");
  await btn(p, "全部題目").click();
  await expect(p.locator(".entry input, .entry svg circle")).toHaveCount(0);
  for (const state of ["答對", "答錯", "未作答"])
    await expect(p.locator(".itemList")).toContainText(state);
  await btn(p, "批次操作").click();
  await expect(p.locator('.entry input[type="checkbox"]')).toHaveCount(12);
  await btn(p, "測驗包").click();
  await p.locator(".packOpen").first().click();
  await expect(active).toHaveText("測驗題庫");
});

for (const type of ["quiz", "notes"])
  test("手機批次標籤、移動及刪除 " + type, async ({ page: p }) => {
    await p.setViewportSize({ width: 320, height: 730 });
    await p.goto("./#/subject/demo-0/" + type);
    await btn(p, type === "quiz" ? "全部題目" : "全部筆記").click();
    const boxes = p.locator(".entry input");
    await btn(p, "批次操作").click();
    await boxes.nth(0).check();
    await boxes.nth(1).check();
    await btn(p, "加標籤").click();
    await p.getByRole("dialog").getByLabel("標籤").fill("複習,必考,複習");
    await btn(p, "加入標籤").click();
    await p.getByLabel("區內搜尋").fill("必考");
    await expect(p.locator(".entry")).toHaveCount(2);
    await btn(p, "批次操作").click();
    await p.getByLabel("全選 2 筆").check();
    await btn(p, "移動").click();
    await p.getByLabel("目標包").selectOption("+");
    await p.getByLabel("新包名稱").fill("困難題材");
    await p.getByLabel("目標章節").selectOption("+");
    await p.getByLabel("新章節名稱").fill("自選");
    await btn(p, "確認移動").click();
    await expect(p.locator(".batchBar")).toHaveCount(0);
    await p.reload();
    await card(p, "困難題材").locator("a").click();
    await expect(p.locator(".entry")).toHaveCount(2);
    await expect(p.locator(".entry").first()).toContainText("#必考");
    await btn(p, "批次操作").click();
    await p.getByLabel("全選 2 筆").check();
    expect(
      await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    ).toBeLessThanOrEqual(0);
    await btn(p, "刪除").click();
    await btn(p, "確認刪除").click();
    await expect(p.locator(".entry")).toHaveCount(0);
    await snapshot(p);
  });

test("手機長列表分頁、排序、未作答、跨頁移動及回到頂部", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 390, height: 750 });
  await p.goto("./#/quiz");
  await expect(p.locator(".entry")).toHaveCount(12);
  await p.getByLabel("排序").selectOption("lowest");
  await expect(p.locator(".entry").first()).toContainText("正確率 0%");
  await btn(p, "未作答").click();
  await expect(p.locator(".entry").first()).toContainText("未作答");
  await p.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await btn(p, "回到頂部").click();
  await expect.poll(() => p.evaluate(() => scrollY)).toBe(0);
  await btn(p, "批次操作").click();
  await p.locator(".row input").first().check();
  await btn(p, "下一頁").click();
  await p.locator(".row input").first().check();
  await expect(p.locator(".batchBar")).toContainText("已選 2 筆");
  await btn(p, "移動").click();
  await p.getByLabel("目標科目").selectOption("demo-1");
  await p.getByLabel("目標包").selectOption("legacy-quiz-demo-1-c1");
  await btn(p, "確認移動").click();
  await expect(p.locator(".batchBar")).toHaveCount(0);
  const data = await snapshot(p);
  const moved = data.questions.filter(
    (q) => q.packId === "legacy-quiz-demo-1-c1",
  );
  expect(moved).toHaveLength(8);
  expect(
    moved.every((q) => q.subjectId === "demo-1" && q.chapterId === "demo-1-c1"),
  ).toBe(true);
});
