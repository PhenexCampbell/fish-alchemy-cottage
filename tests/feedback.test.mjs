// 鱼鱼的意见箱（2026-11-21 用户 m00503）
//
// 测的是三件最容易悄悄坏掉的事：
//   ① 她说同一件事两次 → 合并成一条、count+1，而不是列表里两行；
//   ② 她第一次怎么说的、最近一次怎么说的，两份都得留着（原话不许被覆盖）；
//   ③ 修好之后（fixed）再提同一件事 → 不再并进旧的那条，另起一条新的
//      （否则「已经改了」的条目会被后来的抱怨复活，我们会以为它没修）。
import test from "node:test";
import assert from "node:assert/strict";
import { Store } from "../src/core/store.mjs";
import {
  ensureFeedbackTable,
  addFeedback,
  listFeedback,
  updateFeedback,
  feedbackDigest,
  feedbackCounts,
  topicOf,
} from "../src/core/feedback.mjs";

const fresh = () => {
  const s = new Store();
  ensureFeedbackTable(s.db);
  return s;
};

test("saying the same thing twice merges into one row and keeps both wordings", () => {
  const s = fresh();
  try {
    const a = addFeedback(
      s.db,
      { kind: "problem", text: "出门一趟基本空手回来，不知道是运气还是设计" },
      1000,
    );
    assert.equal(a.merged, false);
    assert.equal(a.count, 1);
    const first = a.item.text;

    const b = addFeedback(
      s.db,
      { kind: "problem", text: "今天去月亮森林啥也没有，回来路上真就觉得自己白走一趟" },
      2000,
    );
    // topic 由第一句决定，两条的第一句不同 ⇒ 这是两个话题，不该合并
    assert.equal(b.merged, false);
    assert.notEqual(b.id, a.id);

    // 同一句开头 ⇒ 合并
    const c = addFeedback(
      s.db,
      { kind: "problem", text: "出门一趟基本空手回来，这次又是" },
      3000,
    );
    assert.equal(c.merged, true);
    assert.equal(c.id, a.id);
    assert.equal(c.count, 2);
    // 第一份原话没被动过，最近的另存
    assert.equal(c.item.text, first);
    assert.equal(c.item.lastText, "出门一趟基本空手回来，这次又是");
    assert.equal(c.item.lastAt, 3000);
  } finally {
    s.close();
  }
});

test("a fixed item does not swallow new complaints", () => {
  const s = fresh();
  try {
    const a = addFeedback(s.db, { text: "攒一箱也炼不成一件" }, 1000);
    updateFeedback(s.db, { id: a.id, status: "fixed", note: "调了产出比" }, 2000);
    const again = addFeedback(s.db, { text: "攒一箱也炼不成一件" }, 3000);
    assert.equal(again.merged, false, "已经改好的不该被后来的抱怨复活");
    assert.notEqual(again.id, a.id);
    const counts = feedbackCounts(s.db);
    assert.equal(counts.fixed, 1);
    assert.equal(counts.open, 1);
  } finally {
    s.close();
  }
});

test("lists open items by how often and how hard she complained", () => {
  const s = fresh();
  try {
    addFeedback(s.db, { text: "甲说了一次" }, 1000);
    const hot = addFeedback(s.db, { text: "乙说了三次" }, 1000);
    addFeedback(s.db, { text: "乙说了三次" }, 2000);
    addFeedback(s.db, { text: "乙说了三次" }, 3000);
    assert.equal(hot.merged, false);
    const { items, counts } = listFeedback(s.db, {});
    assert.equal(items.length, 2);
    assert.equal(items[0].topic, "乙说了三次", "提得多的排前面");
    assert.equal(items[0].count, 3);
    assert.equal(counts.open, 2);

    // 状态筛选
    updateFeedback(s.db, { id: hot.id, status: "planned" }, 4000);
    assert.equal(listFeedback(s.db, { status: "new" }).items.length, 1);
    assert.equal(listFeedback(s.db, { status: "all" }).items.length, 2);
    assert.equal(listFeedback(s.db, { status: "open" }).items.length, 2);
  } finally {
    s.close();
  }
});

test("digest speaks to her in plain words, not dev jargon", () => {
  const s = fresh();
  try {
    assert.match(feedbackDigest(s.db).text, /没有开着的反馈/);
    addFeedback(s.db, { text: "交了委托就断档，下一件事得自己找" }, 1000);
    const d = feedbackDigest(s.db);
    assert.equal(d.open, 1);
    assert.match(d.text, /交过委托|交了委托/);
    assert.match(d.text, /还开着 1 条/);
  } finally {
    s.close();
  }
});

test("bad input is rejected with words she can act on", () => {
  const s = fresh();
  try {
    assert.throws(() => addFeedback(s.db, { text: " " }), /至少 2 个字/);
    assert.throws(() => updateFeedback(s.db, { id: "fb:nope" }), /没有这条反馈/);
    const a = addFeedback(s.db, { text: "随便说说" }, 1000);
    assert.throws(
      () => updateFeedback(s.db, { id: a.id, status: "done" }),
      /状态只能是/,
    );
  } finally {
    s.close();
  }
});

test("giving the title explicitly pins the complaint to that exact item", () => {
  const s = fresh();
  try {
    // 她说完一条，下次换个完全不同的说法接着说 —— 字面相似度只有 0.04，
    // 自动判断救不了，所以要有一条确定的路：把标题原样传回来。
    const a = addFeedback(
      s.db,
      { text: "出门一趟基本空手回来，不知道是运气还是设计" },
      1000,
    );
    const b = addFeedback(
      s.db,
      {
        text: "空手可以，但别让空手成常态。挖到一半、看见什么跑了，那也算有过程",
        topic: a.item.topic,
      },
      2000,
    );
    assert.equal(b.merged, true);
    assert.equal(b.id, a.id);
    assert.equal(b.count, 2);
    // 标题不被改写，还是她第一次起的那个
    assert.equal(b.item.topic, a.item.topic);
    assert.equal(b.item.text, "出门一趟基本空手回来，不知道是运气还是设计");
  } finally {
    s.close();
  }
});

test("digest hands back the titles so she can point at one", () => {
  const s = fresh();
  try {
    const a = addFeedback(s.db, { text: "交了委托就断档" }, 1000);
    const d = feedbackDigest(s.db);
    assert.deepEqual(d.topics, [a.item.topic]);
  } finally {
    s.close();
  }
});

test("topic falls back to the first sentence", () => {
  assert.equal(topicOf("出门空手。真的白走。"), "出门空手");
  assert.equal(topicOf("第一句\n第二句"), "第一句");
  assert.equal(topicOf("   "), "");
});
