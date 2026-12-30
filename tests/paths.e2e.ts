import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { parseBackup } from "../src/model";

const subject = "./#/subject/demo-0/paths";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const detail = (p: Page) => p.getByRole("article", { name: "節點內容" });
const stepTitles = (p: Page) => p.locator(".lp-step strong");
const stepStates = (p: Page) => p.locator(".lp-step b");

async function snapshot(p: Page) {
  await button(p, "備份與還原").click();
  const download = p.waitForEvent("download");
  await button(p, "匯出 JSON 備份").click();
  const buffer = await readFile(await (await download).path());
  await button(p, "關閉").click();
  return { buffer, data: parseBackup(buffer.toString()).data };
}

test("手機匯入路徑、兩次未達標、剛好過關、首頁續學與備份還原", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 390, height: 830 });
  await p.goto(subject);
  const pathName = "資料結構衝刺班";
  const titles = ["時間複雜度", "雜湊與碰撞", "搜尋樹"];
  const nodes = titles.map((title, index) => ({
    title,
    noteTopics: ["觀念 " + (index + 1)],
    quizCount: 2,
    threshold: index === 0 ? 0.5 : 0.8,
  }));
  const before = (await snapshot(p)).data;
  await button(p, "匯入路徑").click();
  const input = p.getByLabel("路徑 JSON");
  await input.fill(
    JSON.stringify({
      pathName,
      nodes: [nodes[0], { title: "示範錯誤", threshold: 80 }],
    }),
  );
  await button(p, "預覽路徑").click();
  await expect(p.getByRole("alert")).toContainText(/第 2 個節點.*threshold/);
  await expect(button(p, "確認匯入")).toHaveCount(0);
  await input.fill(JSON.stringify({ pathName, nodes }));
  await button(p, "預覽路徑").click();
  await expect(p.locator(".pbPreview strong")).toHaveText(titles);
  await button(p, "返回編輯").click();
  await expect(input).toHaveValue(JSON.stringify({ pathName, nodes }));
  await button(p, "預覽路徑").click();
  await button(p, "確認匯入").click();
  await expect(stepTitles(p)).toHaveText(titles);
  await expect(stepStates(p)).toHaveText(["可開始", "已鎖定", "已鎖定"]);
  await expect(button(p, "開始節點測驗")).toBeDisabled();
  await p.locator(".lp-step").nth(1).click();
  await expect(detail(p)).toContainText("請先完成");
  await expect(button(p, "開始節點測驗")).toHaveCount(0);
  await button(p, "回到目前節點").click();
  await expect(detail(p)).toContainText("觀念 1");
  await button(p, "匯入測驗").click();
  await expect(p.locator(".editorPackSummary")).toContainText(titles[0]);
  await p
    .getByLabel("測驗內容")
    .fill("Q: 2 + 2\nANSWER: 4\n---\nQ: 2 × 2\nANSWER: 4");
  await button(p, "預覽解析").click();
  await button(p, "確認匯入 2 題").click();
  await expect(detail(p)).toContainText("2 題");
  for (let trial = 1; trial <= 3; trial++) {
    await button(p, "開始節點測驗").click();
    await p.getByLabel("填空答案").fill(trial === 3 ? "4" : "錯誤");
    await button(p, "下一題").click();
    await p.getByLabel("填空答案").fill("錯誤");
    await button(p, "交卷").click();
    const result = p.locator(".lp-result");
    if (trial === 3) {
      await expect(result).toContainText("1 / 2 題");
      await expect(result).toContainText("已過關 1 / 3");
      await result.getByRole("button", { name: /繼續學習/ }).click();
    } else {
      await expect(result).toContainText("還差 1 題");
      await expect(result).toContainText("50%");
      await expect(result.locator(".lp-help")).toHaveCount(trial - 1);
      await button(p, "回節點複習").click();
      await expect(stepStates(p)).toHaveText(["進行中", "已鎖定", "已鎖定"]);
      await expect(detail(p)).toContainText("還差 50%");
      if (trial === 2) {
        await p.reload();
        await expect(detail(p)).toContainText(/建議先閱讀筆記包.*練習錯題/);
      }
    }
  }
  await expect(stepStates(p)).toHaveText(["已過關", "可開始", "已鎖定"]);
  await expect(detail(p).locator("h2")).toHaveText(titles[1]);
  await p.locator("nav a").first().click();
  const resume = p.getByRole("region", { name: "繼續學習" });
  await expect(resume).toContainText(pathName);
  await expect(resume).toContainText(titles[1]);
  await resume.getByRole("link", { name: /繼續學習/ }).click();
  await expect(detail(p).locator("h2")).toHaveText(titles[1]);
  const saved = await snapshot(p);
  const path = saved.data.learningPaths.find((path) => path.name === pathName)!;
  const steps = saved.data.pathNodes
    .filter((node) => node.pathId === path.id)
    .sort((a, b) => a.order - b.order);
  expect(saved.data.packs).toHaveLength(before.packs.length + 6);
  expect(
    saved.data.questions.filter((q) => q.packId === steps[0].quizPackIds[0]),
  ).toHaveLength(2);
  expect(
    saved.data.nodeProgress.find((progress) => progress.nodeId === steps[0].id),
  ).toMatchObject({
    attempts: 3,
    bestScore: 0.5,
    masteredAt: expect.any(String),
    lastAttemptAt: expect.any(String),
  });
  await button(p, "編輯路徑").click();
  await button(p, "刪除路徑").click();
  await button(p, "確認刪除").click();
  await expect(p.locator(".lp-list")).toBeVisible();
  await expect(p.locator(".lp-list")).not.toContainText(pathName);
  await button(p, "備份與還原").click();
  await p.locator('.backup input[type="file"]').setInputFiles({
    name: "path-backup.json",
    mimeType: "application/json",
    buffer: saved.buffer,
  });
  await p.getByRole("checkbox").check();
  await button(p, "確認還原").click();
  await expect(p.getByRole("dialog")).toHaveCount(0);
  await p.reload();
  await p.goto(subject);
  await p.getByRole("link", { name: new RegExp(pathName) }).click();
  await expect(stepTitles(p)).toHaveText(titles);
  await expect(stepStates(p)).toHaveText(["已過關", "可開始", "已鎖定"]);
  await p.locator(".lp-step").first().click();
  await expect(detail(p)).toContainText("已測驗 3 次");
  expect((await snapshot(p)).data.nodeProgress).toEqual(
    saved.data.nodeProgress,
  );
});

test("手動調整節點順序、沿用既有包，解除綁定保留教材", async ({ page: p }) => {
  await p.goto(subject);
  const before = (await snapshot(p)).data;
  await button(p, "新增路徑").click();
  await p.getByLabel("路徑名稱").fill("手動學習計畫");
  await p.getByLabel("第 1 個節點名稱").fill("綜合題");
  await button(p, "新增節點").click();
  await p.getByLabel("第 2 個節點名稱").fill("基本題");
  await p.getByLabel("第 2 個節點過關門檻（%）").fill("75");
  await button(p, "上移第 2 個節點").click();
  const first = p.locator(".pbNode").first();
  await first.getByRole("button", { name: /筆記包/ }).click();
  await first.getByRole("checkbox", { name: /基礎概念筆記/ }).check();
  await first.getByRole("button", { name: /測驗包/ }).click();
  await first.getByRole("checkbox", { name: /基礎概念測驗/ }).check();
  await first.getByRole("checkbox", { name: /進階主題測驗/ }).check();
  await button(p, "建立路徑").click();
  await expect(stepTitles(p)).toHaveText(["基本題", "綜合題"]);
  await expect(detail(p)).toContainText("75%");
  await expect(detail(p).locator(".lp-pack")).toHaveCount(3);
  await button(p, "調整綁定").click();
  await p.getByRole("checkbox", { name: /進階主題測驗/ }).uncheck();
  await button(p, "儲存綁定").click();
  await expect(detail(p).locator(".lp-pack")).toHaveCount(2);
  const after = (await snapshot(p)).data;
  expect(after.packs).toHaveLength(before.packs.length + 2);
  expect(after.packs).toEqual(expect.arrayContaining(before.packs));
  expect(after.questions).toEqual(before.questions);
  expect(after.notes).toEqual(before.notes);

  const home = p.locator("nav a").first();
  await home.click();
  const resume = p.getByRole("region", { name: "繼續學習" });
  await expect(resume).toContainText("基本題");
  await resume.getByRole("button", { name: "讀筆記" }).click();
  await expect(p.locator("h1")).toHaveText("基礎概念筆記");
  await p.locator(".rowMain").first().click();
  await p.getByRole("link", { name: "回到學習路徑" }).click();
  await expect(detail(p).locator("h2")).toHaveText("基本題");
  await home.click();
  await resume.getByRole("button", { name: "節點測驗" }).click();
  await expect(p.getByRole("dialog")).toHaveAccessibleName("節點測驗 · 1 / 2");
});
