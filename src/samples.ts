import {
  migrateLegacy,
  type LegacyLibrary,
  type Library,
  type Subject,
} from "./model";

export const colors = [
  "#8772d5",
  "#538ed7",
  "#e88d42",
  "#419873",
  "#d66686",
  "#359fae",
  "#b2825c",
  "#8d939f",
];
type Lesson = [string, string, string, string, string];
const courses: [string, string, Subject["category"], number, Lesson[]][] = [
  [
    "資料結構",
    "tree",
    "大學課程",
    2,
    [
      [
        "堆疊與佇列",
        "堆疊只在頂端存取，適合追蹤函式呼叫與復原操作。佇列從尾端加入、從前端取出，可用於排隊。",
        "哪個結構先進先出？",
        "佇列",
        "堆疊",
      ],
      [
        "二元搜尋樹",
        "若鍵值不重複，左子樹的鍵都小於根，右子樹的鍵都大於根。中序走訪會得到遞增序列。",
        "哪種走訪能依序列出二元搜尋樹的鍵值？",
        "中序",
        "後序",
      ],
      [
        "雜湊表",
        "不同的鍵可能映射至相同索引。鏈結法在每個桶內儲存多筆資料，開放定址法會在表內繼續探查。",
        "兩個不同的鍵對應到同一個索引，稱為什麼？",
        "碰撞",
        "遞迴",
      ],
      [
        "鏈結串列",
        "每個節點記錄資料與下一個節點的位置。存取第 $i$ 個節點需要依序走訪，已知前驅時插入只需更新連結。",
        "已知插入點的前驅，單向鏈結串列插入的時間複雜度為何？",
        "$O(1)$",
        "$O(n)$",
      ],
      [
        "最大堆積",
        "最大堆積是一棵完全二元樹，每個父節點都不小於子節點。移除根之後，要將末節點移到根再向下調整。",
        "最大堆積中，哪個位置一定可找到最大值？",
        "根節點",
        "最左葉節點",
      ],
      [
        "圖的走訪",
        "BFS 逐層探索，相鄰頂點會先加入佇列。DFS 則沿著一條路徑走到底再回溯。",
        "無權圖中找最少邊數的路徑，應使用哪種走訪？",
        "BFS",
        "DFS",
      ],
    ],
  ],
  [
    "線性代數",
    "sigma",
    "研究所科目",
    5,
    [
      [
        "矩陣乘法",
        "若 $A$ 為 $m × n$、$B$ 為 $n × p$，則 $AB$ 為 $m × p$。左矩陣每一列與右矩陣每一行取內積。",
        "2×3 與 3×4 的矩陣相乘後維度為何？",
        "2×4",
        "3×3",
      ],
      [
        "特徵值與特徵向量",
        "若非零向量 $v$ 滿足 $Av=\\lambda v$，則 $v$ 是特徵向量。求特徵值可解下列方程式。\n\n$$\n\\det(A-\\lambda I)=0\n$$",
        "特徵向量可以是零向量嗎？",
        "不可以",
        "可以",
      ],
      [
        "行列式",
        "行列式可描述線性變換對有向面積或體積的縮放。兩列交換會改變符號，兩列相同時行列式為零。",
        "方陣的行列式為零，矩陣是否可逆？",
        "不可逆",
        "可逆",
      ],
      [
        "正交基底",
        "正交基底的任意兩個相異向量內積為零。若長度也都是 1，就稱為標準正交基底。",
        "兩個相異的標準正交基底向量內積為多少？",
        "0",
        "1",
      ],
      [
        "秩與零度",
        "對 $n$ 維定義域上的線性映射，像空間維度與核空間維度的和等於 $n$。",
        "一個從五維空間出發的秩為 3 的線性映射，零度為多少？",
        "2",
        "3",
      ],
    ],
  ],
  [
    "作業系統",
    "cpu",
    "大學課程",
    24,
    [
      [
        "行程與執行緒",
        "同一行程內的執行緒共享程式碼與堆積，各自保留暫存器與堆疊。",
        "同一行程中，執行緒各自擁有什麼？",
        "堆疊",
        "程式碼",
      ],
      [
        "死結的必要條件",
        "死結的四個必要條件為互斥、持有並等待、不可搶奪及循環等待。統一資源取得順序可以破壞循環等待。",
        "固定資源申請順序可避免哪項條件？",
        "循環等待",
        "互斥",
      ],
      [
        "虛擬記憶體",
        "分頁將虛擬位址拆成頁號與頁內偏移量。查詢頁表取得實體頁框後，偏移量保持不變。",
        "虛擬位址轉為實體位址時，何者保持不變？",
        "頁內偏移量",
        "頁號",
      ],
      [
        "排程演算法",
        "循環排程為每個就緒行程分配固定時間片。時間片非常大時，行為趨近先到先服務。",
        "哪種排程採用固定時間片？",
        "Round Robin",
        "FCFS",
      ],
    ],
  ],
  [
    "演算法",
    "code",
    "研究所科目",
    48,
    [
      [
        "二分搜尋",
        "在已排序陣列上，每次比較中間元素，將剩餘範圍縮小一半。\\n\\n```python\\ndef find(a, x):\\n    lo, hi = 0, len(a)\\n    while lo < hi:\\n        mid = (lo + hi) // 2\\n        if a[mid] < x:\\n            lo = mid + 1\\n        else:\\n            hi = mid\\n    return lo if lo < len(a) and a[lo] == x else -1\\n```".replaceAll(
          "\\n",
          "\n",
        ),
        "二分搜尋的最差時間複雜度？",
        "$O(\\log n)$",
        "$O(n)$",
      ],
      [
        "動態規劃",
        "將原問題拆成重複子問題，保存已算出的結果。例如斐波那契數列滿足 $F_n=F_{n-1}+F_{n-2}$。",
        "哪個策略可以避免反覆求解相同子問題？",
        "記憶化",
        "隨機選取",
      ],
      [
        "合併排序",
        "將資料平分後遞迴排序，再線性合併。每一層共處理 $n$ 個元素且有約 $\\log_2 n$ 層。",
        "合併排序的最差時間複雜度？",
        "$O(n\\log n)$",
        "$O(n^2)$",
      ],
      [
        "最短路徑",
        "Dijkstra 演算法每次確定一個暫時距離最小的頂點。標準演算法要求邊權非負。",
        "哪一種邊可能破壞 Dijkstra 的正確性？",
        "負權邊",
        "零權邊",
      ],
      [
        "貪婪法",
        "每一步選取當下最有利的可行方案。區間排程若目標是最多不重疊活動，可優先選結束最早的活動。",
        "無權重活動選擇問題可優先選哪一項？",
        "最早結束",
        "最長活動",
      ],
    ],
  ],
  [
    "離散數學",
    "shapes",
    "研究所科目",
    72,
    [
      [
        "命題邏輯",
        "原命題與逆否命題等價。也就是 $P\\to Q$ 和 $\\neg Q\\to\\neg P$ 具有相同的真值。",
        "何者必與原命題等價？",
        "逆否命題",
        "逆命題",
      ],
      [
        "排列與組合",
        "排列考慮順序，組合只考慮選到哪些元素。從 $n$ 個不同元素選 $k$ 個的組合數為 $\\binom{n}{k}$。",
        "從 4 人選 2 位代表，不分先後，有幾種選法？",
        "6",
        "12",
      ],
      [
        "樹的性質",
        "無向樹連通且沒有環。每增加一個葉節點就增加一條邊，因此有 $n$ 個頂點的樹共有 $n-1$ 條邊。",
        "有 9 個頂點的樹有幾條邊？",
        "8",
        "9",
      ],
      [
        "集合運算",
        "聯集包含任一集合中的元素，交集只保留同時出現在兩個集合中的元素。",
        "哪個運算只保留共有元素？",
        "交集",
        "聯集",
      ],
    ],
  ],
  [
    "機率與統計",
    "chart",
    "大學課程",
    120,
    [
      [
        "條件機率",
        "已知事件 $B$ 發生且機率為正，將樣本空間限制在 $B$ 內。\n\n$$\nP(A\\mid B)=\\frac{P(A\\cap B)}{P(B)}\n$$",
        "若 A、B 獨立且 P(B)>0，P(A|B) 等於什麼？",
        "P(A)",
        "P(B)",
      ],
      [
        "期望值",
        "離散隨機變數的期望值是各可能值依其機率加權的總和。期望值的線性性不要求獨立。",
        "公平六面骰的點數期望值？",
        "3.5",
        "3",
      ],
      [
        "變異數",
        "變異數衡量相對於平均值的離散程度，可寫成 $E[X^2]-E[X]^2$。加上一個常數不會改變它。",
        "所有觀測值都加 5，變異數如何變化？",
        "不變",
        "增加 5",
      ],
    ],
  ],
];
const extra: [string, string, string][][] = [
  [
    ["堆疊的英文是什麼？", "stack", "Stack 的 push 與 pop 都在頂端進行。"],
    ["佇列的英文是什麼？", "queue", "Queue 遵守 FIFO 的順序。"],
    [
      "有 7 個節點的完美二元樹共有幾層？",
      "3",
      "各層有 1、2、4 個節點，共有 3 層。",
    ],
    [
      "依序 push(2)、push(5)、pop()，最後留在堆疊頂端的數字？",
      "2",
      "5 會先被取出，留下 2。",
    ],
    [
      "以佇列進行廣度優先搜尋的英文縮寫？",
      "BFS",
      "Breadth-First Search 的縮寫為 BFS。",
    ],
    ["最小堆積中，根節點一定有最小值。", "True", "每個父節點都不大於子節點。"],
  ],
  [
    ["單位矩陣的行列式是多少？", "1", "單位矩陣是對角矩陣，對角線的乘積為 1。"],
    ["矩陣乘法一定符合交換律。", "False", "通常 AB 與 BA 並不相同。"],
    ["二階方陣有兩個不同特徵值 2 和 4，跡是多少？", "6", "跡是特徵值之和。"],
  ],
  [
    ["先到先服務的英文縮寫？", "FCFS", "First Come, First Served。"],
    [
      "分頁能完全消除內部碎片。",
      "False",
      "最後一頁未用完的空間就會造成內部碎片。",
    ],
    [
      "排程時間片越短，上下文切換開銷通常越大。",
      "True",
      "頻繁的排程會帶來切換成本。",
    ],
    [
      "直接儲存最近使用的位址轉換結果的快取，英文縮寫是什麼？",
      "TLB",
      "Translation Lookaside Buffer 快取最近的頁表對應。",
    ],
    [
      "同一行程的執行緒共享堆積。",
      "True",
      "執行緒各自擁有堆疊，但共享行程位址空間。",
    ],
  ],
  [
    ["貪婪法總能求得全域最佳解。", "False", "必須先證明貪婪選擇性質。"],
    [
      "二分搜尋每一步最多保留原範圍的一半。",
      "True",
      "每次比較後都能排除中間元素和另一半區間。",
    ],
    [
      "無權圖中 BFS 可以找到最短路徑。",
      "True",
      "逐層探索保證第一次到達的邊數最少。",
    ],
    [
      "合併排序可以做到穩定排序。",
      "True",
      "相等時先取左半部元素即可保留原順序。",
    ],
  ],
  [
    ["空集合的元素個數？", "0", "空集合不含任何元素。"],
    ["所有的樹都是連通圖。", "True", "樹是連通且無環的無向圖。"],
  ],
  [
    [
      "標準常態分配的平均數是多少？",
      "0",
      "標準常態分配的平均數為 0，變異數為 1。",
    ],
    ["機率可能大於 1。", "False", "任一事件的機率介於 0 和 1 之間。"],
    [
      "兩枚獨立公平硬幣，出現兩個正面的機率？請填小數。",
      "0.25",
      "0.5 乘以 0.5 等於 0.25。",
    ],
    ["常數的變異數是多少？", "0", "常數與自身平均值的差為 0。"],
  ],
];
const ago = (hours: number) =>
  new Date(Date.now() - hours * 3600000).toISOString();
export function legacySampleLibrary(): LegacyLibrary {
  const d: LegacyLibrary = {
    subjects: [],
    chapters: [],
    notes: [],
    questions: [],
    answerHistory: [],
    examRecords: [],
    inboxItems: [],
  };
  courses.forEach(([name, icon, category, hours, lessons], i) => {
    const subjectId = "demo-" + i;
    d.subjects.push({
      id: subjectId,
      name,
      icon,
      category,
      color: colors[i],
      createdAt: ago(500 + i),
    });
    extra[i].forEach(([question, value, explanation], index) => {
      const tf = ["True", "False"].includes(value);
      d.questions.push({
        id: subjectId + "-extra" + index,
        chapterId: subjectId + "-c1",
        subjectId,
        source: "自製",
        createdAt: ago(hours + 20 + index),
        question,
        explanation,
        options: tf ? ["True", "False"] : [],
        answer: tf ? (value === "True" ? "A" : "B") : value,
        type: tf ? "truefalse" : "fill",
      });
    });
    lessons.forEach(([title, body, question, answer, other], n) => {
      const id = subjectId + "-" + n,
        order = n < 2 ? 0 : 1,
        chapterId = subjectId + "-c" + order;
      if (n === 0 || n === 2)
        d.chapters.push({
          id: chapterId,
          subjectId,
          name: order ? "進階主題" : "基礎概念",
          order,
        });
      const createdAt = ago(hours + 6 + n);
      d.notes.push({
        id,
        subjectId,
        chapterId,
        title,
        content: "## 核心概念\n\n" + body + "\n\n### 自我檢核\n\n> " + question,
        tags: [title],
        createdAt,
        updatedAt: createdAt,
      });
      const key = n % 2 ? "A" : "B";
      d.questions.push({
        id,
        subjectId,
        chapterId,
        question,
        type: "single",
        options: n % 2 ? [answer, other] : [other, answer],
        answer: key,
        explanation: body,
        source: "自製",
        createdAt,
      });
      if (i !== 5) {
        const isCorrect = n !== 1 && !(n === 3 && i === 3);
        d.answerHistory.push({
          id,
          questionId: id,
          answeredAt: ago(hours + n),
          userAnswer: isCorrect ? key : key === "A" ? "B" : "A",
          isCorrect,
        });
      }
    });
  });
  return d;
}

export function sampleLibrary(): Library {
  const d = migrateLegacy(legacySampleLibrary());
  addSamplePath(d);
  return d;
}

// Called only on first install and during the one-time database upgrade.
// Reuse the existing demo packs without rewriting any old row or attempt.
export function addSamplePath(d: Library) {
  const subjectId = "demo-0";
  const subject = d.subjects.find((s) => s.id === subjectId);
  if (!subject || subject.name !== courses[0][0] || d.learningPaths.length)
    return;
  const chapters = ["demo-0-c0", "demo-0-c1"];
  for (const chapterId of chapters) {
    if (
      !d.chapters.some((c) => c.id === chapterId && c.subjectId === subjectId)
    )
      return;
    for (const type of ["note", "quiz"]) {
      if (
        !d.packs.some(
          (p) =>
            p.id === "legacy-" + type + "-" + chapterId &&
            p.type === type &&
            p.subjectId === subjectId &&
            p.chapterId === chapterId &&
            !p.archived,
        )
      )
        return;
    }
  }
  const pathId = "demo-path-0";
  d.learningPaths.push({
    id: pathId,
    subjectId,
    name: "資料結構入門",
    description: "從堆疊與佇列開始，再練習雜湊表、堆積與圖的走訪。",
    ownerId: "local",
    createdAt: subject.createdAt,
  });
  chapters.forEach((chapterId, order) => {
    const lessons = courses[0][4];
    d.pathNodes.push({
      id: "demo-node-" + order,
      pathId,
      ownerId: "local",
      title: order ? "雜湊表、鏈結串列、堆積與圖" : "堆疊、佇列與二元搜尋樹",
      order,
      prerequisiteNodeIds: order ? ["demo-node-0"] : [],
      notePackIds: ["legacy-note-" + chapterId],
      quizPackIds: ["legacy-quiz-" + chapterId],
      noteTopics: (order ? lessons.slice(2) : lessons.slice(0, 2)).map(
        ([title]) => title,
      ),
      quizCount: 0,
      masteryThreshold: 0.8,
      status: order ? "locked" : "available",
    });
  });
}

// Only remove subjects containing original sample material. A renamed,
// archived or moved pack, new tag, or imported row protects that subject.
const baseline = sampleLibrary();
const originals = {
  chapters: new Map(baseline.chapters.map((x) => [x.id, x])),
  packs: new Map(baseline.packs.map((x) => [x.id, x])),
  questions: new Map(baseline.questions.map((x) => [x.id, x])),
  notes: new Map(baseline.notes.map((x) => [x.id, x])),
  learningPaths: new Map(baseline.learningPaths.map((x) => [x.id, x])),
  pathNodes: new Map(baseline.pathNodes.map((x) => [x.id, x])),
};
function sameContent<T extends object>(actual: T, expected: T | undefined) {
  return (
    !!expected &&
    Object.keys(expected).every((k) => {
      if (k === "createdAt" || k === "updatedAt") return true;
      const a = actual[k as keyof T],
        b = expected[k as keyof T];
      return (
        a === b ||
        (Array.isArray(a) &&
          Array.isArray(b) &&
          a.length === b.length &&
          a.every((item, i) => item === b[i]))
      );
    })
  );
}
export function removableSamples(d: Library) {
  const protectedIds = new Set(
    [...d.examRecords, ...d.inboxItems].map((x) => x.subjectId),
  );
  for (const n of d.notes)
    if (n.updatedAt !== n.createdAt) protectedIds.add(n.subjectId);
  const progress = new Set(d.nodeProgress.map((p) => p.nodeId));
  const paths = new Map(d.learningPaths.map((p) => [p.id, p.subjectId]));
  for (const node of d.pathNodes) {
    const sid = paths.get(node.pathId);
    if (
      sid &&
      (progress.has(node.id) ||
        !sameContent(node, originals.pathNodes.get(node.id)))
    )
      protectedIds.add(sid);
  }
  for (const table of [
    "chapters",
    "packs",
    "notes",
    "questions",
    "learningPaths",
  ] as const) {
    for (const item of d[table]) {
      if (
        !item.subjectId.startsWith("demo-") ||
        protectedIds.has(item.subjectId)
      )
        continue;
      if (!sameContent(item, originals[table].get(item.id)))
        protectedIds.add(item.subjectId);
    }
  }
  return d.subjects
    .filter(
      (s) =>
        !protectedIds.has(s.id) &&
        sameContent(
          s,
          baseline.subjects.find((x) => x.id === s.id),
        ),
    )
    .map((s) => s.id);
}
