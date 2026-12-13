// 更新说明（2026-12-01 用户 m03682）：
//   「你修正了 bug 之后鱼鱼能够查到你修了」
//
// 测四件最容易悄悄坏掉的事：
//   ① 同一条 id 重复写不会变成两条（我这边补文案时不该多出一行）；
//   ② 她看过之后 unseen 真的会减少（否则「还有几条没看」是假的）；
//   ③ 已读只影响她自己那份，条目本身不删（她要能翻三个月前改过什么）；
//   ④ digest 给的是中文，不出现 fix/feat 这种她看不懂的词。
import test from "node:test";
import assert from "node:assert/strict";
import { Store } from "../src/core/store.mjs";
import {
  ensureDevLogTable,
  addDevLog,
  listDevLog,
  readDevLog,
  markDevLogSeen,
  devlogDigest,
  devlogUnread,
} from "../src/core/devlog.mjs";

const fresh = () => {
  const s = new Store();
  ensureDevLogTable(s.db);
  return s;
};

test("writing the same id twice keeps one row and updates nothing else", () => {
  const s = fresh();
  try {
    const a = addDevLog(
      s.db,
      { id: "dl:1a-aaa", kind: "fix", title: "出门采集会空手", text: "现在至少带得回一样" },
      1000,
    );
    assert.equal(a.created, true);
    const b = addDevLog(
      s.db,
      { id: "dl:1a-aaa", kind: "fix", title: "出门采集会空手", text: "现在至少带得回一样" },
      2000,
    );
    assert.equal(b.created, false, "同一个 id 不该变成第二条");
    assert.equal(listDevLog(s.db, {}).items.length, 1);
  } finally {
    s.close();
  }
});

test("marking seen drops the unread count and keeps the rows", () => {
  const s = fresh();
  try {
    addDevLog(s.db, { kind: "fix", title: "甲那条", text: "" }, 1000);
    addDevLog(s.db, { kind: "add", title: "乙那条", text: "" }, 2000);
    assert.equal(devlogUnread(s.db), 2);

    const one = listDevLog(s.db, {}).items[0];
    markDevLogSeen(s.db, [one.id]);
    assert.equal(devlogUnread(s.db), 1);
    assert.equal(listDevLog(s.db, {}).items.length, 2, "标记已读不该删条目");

    markDevLogSeen(s.db);
    assert.equal(devlogUnread(s.db), 0);
    assert.equal(listDevLog(s.db, {}).items.length, 2);
  } finally {
    s.close();
  }
});

test("newest first, and it says which ones are still unseen", () => {
  const s = fresh();
  try {
    addDevLog(s.db, { kind: "fix", title: "老的那条", text: "" }, 1000);
    addDevLog(s.db, { kind: "add", title: "新的那条", text: "" }, 5000);
    const { items } = listDevLog(s.db, {});
    assert.equal(items[0].title, "新的那条", "新的排前面");
    const d = devlogDigest(s.db);
    assert.equal(d.unread, 2);
    assert.match(d.text, /新的那条/);
    assert.match(d.text, /还没看过/);
  } finally {
    s.close();
  }
});

test("digest speaks in words she can read, not fix/feat", () => {
  const s = fresh();
  try {
    assert.match(devlogDigest(s.db).text, /暂时还没有更新说明/);
    addDevLog(s.db, { kind: "fix", title: "投料对不上", text: "槽位只认一组的问题修了" }, 1000);
    const d = devlogDigest(s.db);
    assert.match(d.text, /修好了/, "用「修好了」不是「fix」");
    assert.doesNotMatch(d.text, /\bfix\b|\bfeat\b/);
  } finally {
    s.close();
  }
});

test("an item can point back at the feedback she filed", () => {
  const s = fresh();
  try {
    addDevLog(
      s.db,
      { kind: "fix", title: "空手回来", text: "产出比调过了", feedback: "fb:abc123" },
      1000,
    );
    const hit = listDevLog(s.db, { feedback: "fb:abc123" }).items;
    assert.equal(hit.length, 1);
    assert.equal(hit[0].feedback, "fb:abc123");
    assert.equal(listDevLog(s.db, { feedback: "fb:nope" }).items.length, 0);
    assert.equal(readDevLog(s.db, hit[0].id).kindLabel, "修好了");
  } finally {
    s.close();
  }
});

test("a title that is too short is rejected with words she can act on", () => {
  const s = fresh();
  try {
    assert.throws(() => addDevLog(s.db, { title: " " }), /标题太短/);
    assert.throws(() => addDevLog(s.db, { title: "一" }), /标题太短/);
  } finally {
    s.close();
  }
});
