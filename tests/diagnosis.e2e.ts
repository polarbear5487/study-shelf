import { test, expect, type Page } from "@playwright/test";

const click = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).click();

async function answerFirstNode(page: Page) {
  for (let i = 0; i < 2; i++) {
    const question = page.locator(".prompt");
    await expect(question).toContainText(/先進先出|二元搜尋樹/);
    const option = (await question.innerText()).includes("先進先出")
      ? "佇列"
      : "中序";
    await page.locator(".option").filter({ hasText: option }).click();
    if (!i) await click(page, "下一題");
  }
}

test("診斷分節點計分，總分未達標仍可跳過已掌握的第一節", async ({
  page: p,
}) => {
  await p.goto("./");
  await p.locator("nav").getByRole("link", { name: "學習路徑" }).click();
  await p.locator(".lp-card").filter({ hasText: "資料結構入門" }).click();
  await click(p, "診斷測驗");
  await expect(p.locator(".lp-diagnose")).toContainText("共 5 題 · 2 個節點");
  await click(p, "開始診斷");
  await answerFirstNode(p);
  await click(p, "交卷");
  await click(p, "確認交卷");
  await expect(p.locator(".summary")).toContainText("40%");
  const rows = p.locator(".lp-result-row");
  await expect(rows.nth(0)).toContainText("已過關");
  await expect(rows.nth(1)).toContainText("未達門檻");
  await click(p, "完成");
  await p.reload();
  await expect(p.locator(".lp-step b")).toHaveText(["已過關", "可開始"]);
  await expect(p.locator(".lp-detail")).toContainText("已測驗 0 次");
  await click(p, "診斷測驗");
  await expect(p.locator(".lp-diagnose")).toContainText("共 3 題 · 1 個節點");
  await click(p, "取消");
  await p.locator(".brand").click();
  await expect(p.locator(".lp-resume")).toContainText("雜湊表");
  await expect(p.locator(".lp-fraction")).toContainText("1 / 2");
});

test("一般包考試可通過唯一對應的節點，縮小題數時不會誤判", async ({
  page: p,
}) => {
  await p.goto("./#/pack/legacy-quiz-demo-0-c0");
  await click(p, "開始測驗");
  await expect(p.locator(".quizSetup")).toContainText("完成後計入");
  await click(p, "自訂");
  await p.locator(".quizCustom input").fill("1");
  await expect(p.locator(".quizSetup")).not.toContainText("完成後計入");
  await p
    .getByRole("dialog")
    .getByRole("button", { name: "全部", exact: true })
    .click();
  await click(p, "考試模式");
  await click(p, "開始作答");
  await answerFirstNode(p);
  await click(p, "交卷");
  await expect(p.locator(".lp-result")).toContainText("已過關 1 / 2");
  await click(p, "完成");
  await p.goto("./#/path/demo-path-0");
  await expect(p.locator(".lp-step b")).toHaveText(["已過關", "可開始"]);
});
