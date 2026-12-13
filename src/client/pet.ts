// 工房 / 工会里的立绘。
// 这两间房是「静态底图 + 热区」，不走 Phaser，所以没法直接复用 room.ts 的精灵。
// 做法：把 Phaser 用的精灵表预先摊成「单行条带」（probe-pet-strip.mjs 生成
// `pet-<名字>-strip.webp`），这里用纯 CSS 的 steps() 播，帧数/帧率写死在下面的表里。
// 好处：切房间时立绘立刻在那儿，不需要第二套 Phaser 场景。

type Clip = { frames: number; fps: number };

const CLIPS: Record<string, Clip> = {
  idle: { frames: 12, fps: 6 },
  walk_left: { frames: 8, fps: 8 },
  walk_right: { frames: 8, fps: 8 },
  sleep: { frames: 16, fps: 6 },
  wake: { frames: 11, fps: 8 },
  tea: { frames: 16, fps: 8 },
  eat_taiyaki: { frames: 17, fps: 8 },
  eat_rice: { frames: 9, fps: 3 },
  read: { frames: 12, fps: 3 },
  sing: { frames: 9, fps: 3 },
  expr_smile: { frames: 12, fps: 6 },
  expr_sad: { frames: 12, fps: 6 },
  expr_angry: { frames: 12, fps: 6 },
  expr_sleepy: { frames: 12, fps: 6 },
  headpat: { frames: 7, fps: 4 },
  spin: { frames: 9, fps: 8 },
};

// 和 room.ts 的 update() 同一套判断顺序，只挑「她此刻在干什么」。
function clipFor(w: any): string {
  const a = w?.activity || {};
  const name = String(a.name || "idle");
  if (name === "sleep") return "sleep";
  if (name === "walk") return "walk_right";
  if (name === "read") return "read";
  if (name === "sing") return "sing";
  if (name === "tea") return "tea";
  if (name === "eat") return a.mealKind === "drink" ? "tea" : "eat_rice";
  const mood = w?.mood?.expression;
  if (["smile", "sleepy", "sad", "angry"].includes(String(mood))) {
    return "expr_" + mood;
  }
  return "idle";
}

function paint(el: HTMLElement | null, w: any) {
  if (!el) return;
  const inner = el.querySelector<HTMLElement>(".room-pet-inner");
  if (!inner) return;
  // 她出门了就不画（和客厅里 Phaser 那套一致）
  if (w?.travel?.phase === "away") {
    el.hidden = true;
    return;
  }
  el.hidden = false;
  const clip = clipFor(w);
  const info = CLIPS[clip] || CLIPS.idle;
  const key = `${clip}:${info.frames}`;
  if (inner.dataset.clip === key) return;
  inner.dataset.clip = key;
  inner.style.setProperty("--n", String(info.frames));
  inner.style.backgroundImage = `url("/assets/pet-${clip}-strip.webp")`;
  // 动画时长按帧率算；动画名固定在 CSS 里（pet-strip-frames），这里只改时长。
  inner.style.animation = "none";
  void inner.offsetWidth; // 强制回流，让同一段动画能重新开始
  inner.style.animation =
    `pet-strip-frames ${(info.frames / info.fps).toFixed(2)}s steps(${info.frames}) infinite`;
}

export function syncRoomPets(w: any) {
  // 2026-11-08 用户：「工房和工会鱼鱼立绘就不要出现了，因为比例问题会很奇怪」。
  // 这两间房是静态底图，鱼鱼只能靠 CSS 叠上去，和底图里的家具/前台不是同一个透视，
  // 一放上去比例就打架。所以干脆不画 —— 客厅那套 Phaser 立绘不受影响。
  void w;
}
