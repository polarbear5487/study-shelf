import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { example } from "../src/quiz";

const body =
  String.raw`# 複習向量
行列式非零，線性轉換可逆。\(x^2\)，還有 $x_2$。

\[
 \sum_{n=1}^{3}n = 6
\]

|名詞|說明|
|----|----|
|演練|代數|

` + '\n```ts\nconsole.log("hello")\n```';
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const upload = (name: string, text: string) => ({
  name,
  mimeType: "text/plain",
  buffer: Buffer.from(text),
});
async function backup(p: Page) {
  await button(p, "備份與還原").click();
  const download = p.waitForEvent("download");
  await button(p, "匯出 JSON 備份").click();
  const f = await download;
  const json = JSON.parse(await readFile(await f.path(), "utf8"));
  await button(p, "關閉").click();
  return json;
}
async function noOverflow(p: Page) {
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(0);
  expect(
    await p.evaluate(() =>
      [...document.querySelectorAll(".dialogBody,.dialogFoot")]
        .map((el) => el.scrollWidth - el.clientWidth)
        .reduce((a, b) => Math.max(a, b), 0),
    ),
  ).toBeLessThanOrEqual(1);
}
for (const width of [390, 1366]) {
  test("完整匯入、作答、搜尋、備份還原 " + width, async ({ page: p }) => {
    const errors: string[] = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.setViewportSize({ width, height: 830 });
    await p.goto("./");
    await expect(p.locator(".card")).toHaveCount(6);
    await button(p, "清除範例資料").click();
    await button(p, "確認刪除").click();
    await expect(p.locator(".card")).toHaveCount(0);
    await button(p, "新增科目").first().click();
    await p.getByLabel("科目名稱").fill("工程數學");
    await button(p, "研究所科目").last().click();
    await button(p, "青色").click();
    await button(p, "計算機").click();
    await button(p, "建立科目").click();
    await button(p, "匯入筆記").click();
    await p.getByLabel("新章節名稱").fill("向量空間");
    await p.getByLabel("Markdown 內容").fill(body);
    await button(p, "預覽筆記").click();
    await expect(p.locator(".katex")).toHaveCount(3);
    await expect(p.locator("pre code")).toContainText("hello");
    await expect(p.locator("table")).toHaveCount(1);
    await noOverflow(p);
    await button(p, "確認匯入").click();
    await expect(p.locator(".paper h1")).toHaveText("複習向量");
    await p.reload();
    await expect(p.locator(".katex")).toHaveCount(3);
    await button(p, "編輯筆記").click();
    await p.getByLabel("標籤").fill("期末考,課本");
    await button(p, "儲存筆記").click();
    await expect(p.locator(".tags")).toContainText("#期末考");
    await p.getByRole("link", { name: "工程數學" }).click();
    await p.getByRole("link", { name: "測驗", exact: true }).click();
    await button(p, "匯入測驗").click();
    await p
      .getByLabel("測驗內容")
      .fill(example.replace("ANSWER: A, C", "ANSWER: X"));
    await button(p, "預覽解析").click();
    await expect(p.getByRole("alert")).toContainText("第 2 題");
    await expect(button(p, "匯入並作答")).toHaveCount(0);
    await button(p, "返回編輯").click();
    await p.getByLabel("測驗內容").fill(example);
    await button(p, "預覽解析").click();
    await expect(p.locator(".parsed")).toHaveCount(5);
    await noOverflow(p);
    await button(p, "匯入並作答").click();
    await button(p, "開始作答").click();
    for (const [i, choices] of [[1], [2, 0], [0], [], [1]].entries()) {
      const options = p.locator(".option");
      if (!choices.length) await p.getByLabel("填空答案").fill("8");
      for (const idx of choices) await options.nth(idx).click();
      await button(p, "送出答案").click();
      await expect(p.locator(".solution h3")).toContainText(
        i === 4 ? "答錯了" : "答對了",
      );
      await expect(p.locator(".solution h4")).toHaveText("解析");
      await noOverflow(p);
      await button(p, i === 4 ? "查看結果" : "下一題").click();
    }
    await expect(p.locator(".summary")).toContainText("80%");
    await button(p, "完成").click();
    await p.reload();
    await expect(p.locator(".packOpen")).toHaveCount(1);
    await p.locator(".packOpen").click();
    await expect(p.locator(".row")).toHaveCount(5);
    await expect(p.locator(".row").first()).toContainText("FIFO");
    await button(p, "搜尋").click();
    await p.getByRole("dialog").getByRole("searchbox").fill("行列式非零");
    await expect(p.locator(".results h3")).toHaveText("工程數學");
    await p.locator(".results .rowMain").click();
    await expect(p.locator(".paper h1")).toHaveText("複習向量");
    await p.keyboard.press("Control+k");
    await p.getByRole("dialog").getByRole("searchbox").fill("fifo");
    await p.locator(".results .rowMain").click();
    await expect(p.locator(".questionPreview")).toContainText("先進先出");
    await expect(p.locator(".questionPreview .solution")).toHaveCount(0);
    await button(p, "顯示答案").click();
    await expect(p.locator(".questionPreview .solution")).toContainText(
      "正確答案",
    );
    await button(p, "關閉").click();
    const before = await backup(p);
    expect(before.data.answerHistory).toHaveLength(5);
    expect(before.data.notes[0].content).toEqual(body);
    await button(p, "刪除筆記").click();
    await button(p, "確認刪除").click();
    await p.locator("nav a").first().click();
    await expect(p.locator(".stats")).toContainText("80%");
    await button(p, "工程數學選單").click();
    await button(p, "編輯科目").click();
    await p.getByLabel("科目名稱").fill("工程");
    await button(p, "儲存變更").click();
    await button(p, "工程選單").click();
    await button(p, "刪除科目").click();
    await button(p, "確認刪除").click();
    await expect(p.locator(".card")).toHaveCount(0);
    await button(p, "備份與還原").click();
    const file = p.locator("dialog input[type=file]");
    await file.setInputFiles(upload("bad.json", '{"data":{}}'));
    await expect(p.getByRole("alert")).toBeVisible();
    await file.setInputFiles(upload("save.json", JSON.stringify(before)));
    await expect(button(p, "確認還原")).toBeDisabled();
    await p.getByRole("checkbox").check();
    await button(p, "確認還原").click();
    await expect(p.locator(".card")).toHaveCount(1);
    await p.reload();
    const after = await backup(p);
    expect(after.data).toEqual(before.data);
    expect(errors).toEqual([]);
  });
}

test("檔案、圖片貼上與手機版面", async ({ page: p }) => {
  await p.goto("./");
  for (const width of [320, 360, 390, 430, 620, 768, 900, 1024, 1280]) {
    await p.setViewportSize({ width, height: 740 });
    await expect(p.locator(".hero")).toBeVisible();
    await noOverflow(p);
    await button(p, "清單檢視").click();
    await noOverflow(p);
    await button(p, "格狀檢視").click();
  }
  await p.setViewportSize({ width: 360, height: 730 });
  await button(p, "切換為深色模式").click();
  await p.reload();
  await expect(p.locator("html")).toHaveAttribute("data-theme", "dark");
  await button(p, "匯入資料").click();
  await p.locator("dialog select").first().selectOption("demo-0");
  await p
    .locator('input[accept=".md,.txt,.json"]')
    .setInputFiles(upload("notes.md", body));
  const editor = p.getByLabel("Markdown 內容");
  await expect(editor).toHaveValue(body);
  await editor.evaluate((el) => {
    const transfer = new DataTransfer();
    const canvas = document.createElement("canvas");
    const pixel = atob(canvas.toDataURL().split(",")[1]);
    transfer.items.add(
      new File([Uint8Array.from(pixel, (s) => s.charCodeAt(0))], "pic.png", {
        type: "image/png",
      }),
    );
    el.dispatchEvent(
      new ClipboardEvent("paste", {
        bubbles: true,
        clipboardData: transfer,
        cancelable: true,
      }),
    );
  });
  await expect(editor).toHaveValue(/shelf-image:/);
  await button(p, "預覽筆記").click();
  await expect(p.locator("dialog img")).toBeVisible();
  await button(p, "確認匯入").click();
  await expect(p.locator(".paper img")).toBeVisible();
  await p.reload();
  await expect(p.locator(".paper img")).toHaveJSProperty("naturalWidth", 300);
  await button(p, "編輯筆記").click();
  await expect(editor).toHaveValue(/shelf-image:/);
  await button(p, "儲存筆記").click();
  await expect(p.locator(".paper img")).toHaveJSProperty("naturalWidth", 300);
  const withImages = await backup(p);
  expect(
    withImages.data.notes.find((n: { title: string }) => n.title === "複習向量")
      .content,
  ).toContain("data:image/png;base64,");
  await noOverflow(p);
  await p.locator("nav a").first().click();
  await button(p, "匯入資料").click();
  await p.locator("dialog select").first().selectOption("demo-1");
  await p
    .locator('input[accept=".md,.txt,.json"]')
    .setInputFiles(upload("quiz.txt", example));
  await button(p, "預覽解析").click();
  await expect(p.locator(".parsed")).toHaveCount(5);
  await button(p, "確認匯入 5 題").click();
  await expect(p.locator(".packOpen")).toHaveCount(3);
  await button(p, "全部題目").click();
  await expect(p.locator(".row")).toHaveCount(12);
  await button(p, "下一頁").click();
  await expect(p.locator(".row")).toHaveCount(1);
});

test("新增筆記後跨科目搜尋，匯入 JSON 保留全數十一張資料表", async ({
  page: p,
}) => {
  await p.goto("./");
  await p.locator("nav a").nth(1).click();
  await button(p, "新增筆記").click();
  await p.locator("dialog select").first().selectOption("demo-2");
  await p.getByLabel("筆記標題").fill("共用關鍵詞");
  await p.getByLabel("Markdown 內容").fill("在此比較堆疊與佇列。");
  await button(p, "儲存筆記").click();
  await expect(p.locator(".paper")).toContainText("共用關鍵詞");
  await button(p, "搜尋").click();
  await p.getByRole("dialog").getByRole("searchbox").fill("堆疊與佇列");
  await expect(p.locator(".results h3")).toHaveCount(2);
  await button(p, "關閉").click();
  const data = await backup(p);
  expect(data.version).toBe(3);
  expect(Object.keys(data.data)).toHaveLength(11);
  data.data.examRecords.push({
    id: "exam1",
    ownerId: "local",
    subjectId: "demo-2",
    year: 2024,
    school: "大學",
    title: "春季考試",
    status: "todo",
    note: "筆記",
  });
  data.data.inboxItems.push({
    id: "item1",
    ownerId: "local",
    subjectId: "demo-0",
    rawContent: "待整理",
    createdAt: new Date().toISOString(),
  });
  await p.locator("nav a").first().click();
  await button(p, "匯入資料").click();
  await p
    .locator('input[accept=".md,.txt,.json"]')
    .setInputFiles(upload("archive.json", JSON.stringify(data)));
  await expect(p.locator(".backupPreview")).toContainText("1 份考古題");
  await p.getByRole("checkbox").check();
  await button(p, "確認還原").click();
  await expect(p.getByRole("dialog")).toHaveCount(0);
  await p.reload();
  const result = await backup(p);
  for (const key of Object.keys(data.data)) {
    const byId = (a: { id: string }, b: { id: string }) =>
      a.id.localeCompare(b.id);
    expect(data.data[key].sort(byId)).toEqual(result.data[key].sort(byId));
  }
  await button(p, "清除範例資料").click();
  await button(p, "確認刪除").click();
  await expect(p.locator(".card")).toHaveCount(2);
  await p.getByText("作業系統", { exact: true }).click();
  await button(p, "全部筆記").click();
  await expect(p.locator(".rows")).toContainText("共用關鍵詞");
});
