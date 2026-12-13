// 出门便条：留在书桌上的一句话。
// 2026-11-08 用户要求把「出去转」这类笼统说法改成具体的活（采矿/采药/钓鱼），
// 所以除了通用池，再按地点类型给一组，说清这一趟是去干什么。
const generic = [
  "出去溜达啦，等我回来",
  "我去转一小圈，回见啦",
  "出门透口气，晚点回来",
  "我先溜啦，回来再聊",
  "走啦，回来带点故事",
  "出门啦，给我留盏灯",
  "去逛逛，回来接着说",
  "出门看看有没有新鲜事",
  "路上顺便买点东西，马上回",
  "带上门啦，别把汤煮糊了",
  "去外面吹吹风，脑袋清醒些",
  "脚有点痒，出去走两步",
  "去看看天色，一会儿就回",
  "有点闲不住，出去转转",
  "去看一眼街角那棵树",
  "出门散散，回来再继续弄",
  "去外面透透气，屋里太闷",
  "我去街上晃一下，很快回",
  "溜达一会儿，别担心我",
];

const byAction = {
  herb: [
    "去揪点草叶回来，很快",
    "蹲一会儿就回，篮子里得装满",
    "去认认新长出来的那几种，晚点回",
    "出去采药啦，回来熬锅新的",
  ],
  mining: [
    "去敲几块石头，回来给你看",
    "锤子带上啦，去矿上转一圈",
    "下山可能有点脏，别嫌我",
    "去挖点能用的矿，晚点回",
  ],
  fishing: [
    "去钓会儿鱼，坐一下午也不亏",
    "带上竿啦，有收获就回来",
    "去水边待着，晚了别等我吃饭",
    "钓鱼去了，回来给你加个菜",
  ],
};

const withPlace = {
  herb: (place) => ["我去" + place + "采点药", "去" + place + "看看长什么新草了"],
  mining: (place) => ["我去" + place + "敲石头", "去" + place + "挖点东西回来"],
  fishing: (place) => ["我去" + place + "钓鱼", "去" + place + "水边坐会儿"],
};

export function departureNote(trip, recent = []) {
  const place = trip.place?.label || "";
  const action = trip.place?.action;
  const notes = [
    ...generic,
    ...(byAction[action] || []),
    ...(withPlace[action] ? withPlace[action](place) : []),
    ...(place ? ["我先去" + place + "溜达啦"] : []),
  ];
  const available = notes.filter((x) => !recent.includes(x));
  const pool = available.length ? available : notes;
  return pool[Math.floor(Math.random() * pool.length)];
}
