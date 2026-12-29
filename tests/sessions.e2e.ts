import { expect, test, type Page } from "@playwright/test";
import type { AnswerHistory } from "../src/model";

const click = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).click();
const choice = (page: Page, name: string) =>
  page.getByRole("dialog").getByRole("button", { name, exact: true });

// Read the actual persisted rows, including while the exam dialog is open.
// Demo history is migrated with a null sessionId.
async function attempts(page: Page) {
  return page.evaluate(
    () =>
      new Promise<AnswerHistory[]>((resolve, reject) => {
        const request = indexedDB.open("StudyShelf-v1");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const rows = db
            .transaction("answerHistory")
            .objectStore("answerHistory")
            .getAll();
          rows.onerror = () => reject(rows.error);
          rows.onsuccess = () =>
            resolve(rows.result.filter((row) => row.sessionId !== null));
          db.close();
        };
      }),
  );
}

async function openSetup(page: Page, chapter: string) {
  await page.goto("./#/subject/demo-0/quiz");
  await page.locator(".packOpen").filter({ hasText: chapter }).click();
  await click(page, "開始測驗");
  await expect(page.getByRole("dialog", { name: "測驗設定" })).toBeVisible();
  await expect(choice(page, "這個包")).toHaveAttribute("aria-pressed", "true");
}

test("科目與全域不顯示包和章節範圍，待複習與科目錯題一致", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const scopes = page.locator(".quizScopes button");
  const expected = ["整個科目", "只練答錯", "只練未作答", "待複習"];
  await page.goto("./#/quiz");
  await click(page, "開始測驗");
  await expect(scopes).toHaveText(expected);
  await choice(page, "取消").click();
  await page.goto("./#/subject/demo-0/quiz");
  await click(page, "開始測驗");
  await expect(scopes).toHaveText(expected);
  await choice(page, "待複習").click();
  await expect(page.locator(".sessionCount")).toHaveText("本次 1 題");
  await expect(page.getByLabel("測驗包", { exact: true })).toHaveCount(0);
  await choice(page, "開始作答").click();
  await expect(page.locator(".prompt")).toContainText("二元搜尋樹");
  await choice(page, "關閉").click();
  await page
    .getByRole("button", { name: "章節測驗", exact: true })
    .first()
    .click();
  await expect(scopes).toHaveText(["整個章節", ...expected]);
  await expect(choice(page, "整個章節")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

test("測驗包可切換範圍，隨機抽取指定題數，逐題練習共用同一場次", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 820 });
  await openSetup(page, "進階主題");
  const count = page.locator(".sessionCount");
  await expect(count).toHaveText("本次 10 題");
  await choice(page, "待複習").click();
  await expect(count).toHaveText("可選 0 題");
  await expect(choice(page, "開始作答")).toBeDisabled();
  await click(page, "整個章節");
  await expect(page.getByLabel("測驗章節")).toHaveValue("demo-0-c1");
  await click(page, "整個科目");
  await expect(count).toHaveText("本次 12 題");
  await click(page, "只練答錯");
  await expect(count).toHaveText("本次 1 題");
  await click(page, "只練未作答");
  await expect(count).toHaveText("本次 6 題");
  await click(page, "這個包");
  await expect(count).toHaveText("本次 10 題");
  await click(page, "10 題");
  await expect(choice(page, "20 題")).toBeDisabled();
  await click(page, "自訂");
  const input = page.getByLabel("自訂題數");
  await input.fill("11");
  await expect(choice(page, "開始作答")).toBeDisabled();
  await input.fill("3");
  await click(page, "隨機");
  await expect(choice(page, "隨機")).toHaveAttribute("aria-pressed", "true");
  await click(page, "開始作答");
  for (let i = 1; i <= 3; i++) {
    await expect(page.getByRole("dialog")).toHaveAccessibleName(
      "測驗練習 · " + i + " / 3",
    );
    await expect(page.locator(".prompt .markdown")).toBeVisible();
    const fill = page.getByLabel("填空答案");
    if (await fill.count()) await fill.fill("sample");
    else await page.locator("dialog .option").first().click();
    await click(page, "送出答案");
    await expect(page.locator("dialog .solution h4")).toHaveText("解析");
    expect(await attempts(page)).toHaveLength(i);
    await click(page, i === 3 ? "查看結果" : "下一題");
  }
  await expect(page.locator(".summary")).toBeVisible();
  const rows = await attempts(page);
  expect(new Set(rows.map((r) => r.questionId)).size).toBe(3);
  expect(new Set(rows.map((r) => r.sessionId)).size).toBe(1);
  expect(
    rows.every(
      (r) =>
        r.ownerId === "local" &&
        r.sessionId &&
        /^demo-0-(?:extra[0-5]|[2-5])$/.test(r.questionId),
    ),
  ).toBe(true);
});

test("考試計時與修改答案，交卷後才儲存並提供解析，再考時場次獨立", async ({
  page,
}) => {
  await openSetup(page, "基礎概念");
  await click(page, "考試模式");
  await click(page, "開始作答");
  await expect(page.locator(".examTimer")).toHaveText(
    /^00:0[1-9]$|^00:[1-5]\d$/,
  );
  await page.locator("dialog .option").first().click();
  await click(page, "下一題");
  await page.locator("dialog .option").first().click();
  await click(page, "上一題");
  await expect(page.locator("dialog .option").first()).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.locator("dialog .option").last().click();
  await expect(page.locator("dialog .solution")).toHaveCount(0);
  await expect(page.locator("dialog .right,dialog .wrong")).toHaveCount(0);
  expect(await attempts(page)).toHaveLength(0);
  await click(page, "交卷");
  await expect(page.locator(".summary")).toContainText("100%");
  await expect(page.locator(".sessionTime")).toContainText("作答時間");
  const rows = await attempts(page);
  expect(rows).toHaveLength(2);
  expect(
    rows.every((r) => r.isCorrect && r.sessionId === rows[0].sessionId),
  ).toBe(true);
  await click(page, "查看解析");
  await expect(page.locator("dialog .solution h3")).toContainText("答對了");
  await page.getByLabel("前往題目").selectOption("1");
  await expect(page.locator("dialog .solution h4")).toHaveText("解析");
  await click(page, "查看結果");
  await click(page, "再練習一次");
  await page.locator("dialog .option").first().click();
  await click(page, "交卷");
  await expect(page.getByRole("dialog", { name: "確認交卷" })).toContainText(
    "1 題未作答",
  );
  expect(await attempts(page)).toHaveLength(2);
  await click(page, "確認交卷");
  await expect(page.locator(".summary")).toContainText("未作答 1 題");
  await click(page, "完成");
  await page.reload();
  await expect(page.locator(".itemList")).toBeVisible();
  const saved = await attempts(page);
  expect(saved).toHaveLength(3);
  expect(new Set(saved.map((r) => r.sessionId)).size).toBe(2);
  expect(saved.filter((r) => !r.isCorrect).map((r) => r.questionId)).toEqual([
    "demo-0-0",
  ]);
});
