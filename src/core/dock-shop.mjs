// 船坞兑换单（纯数据）。2026-12-29：从 workshop.mjs 抽出来 ——
// sources.mjs 要在「素材获取方式」里写清「云港空港船坞 · 船坞料包」这条兑换渠道，
// 但 workshop.mjs 反过来 import sources.mjs，放在同一个文件里会成环。
// 这里只放数据，没有依赖。
// 船坞兑换单：id=货品 id、price=船坞工票、give=给什么料（数量）。
export const DOCK_SHOP = [
  {
    id: "dock_pack_fire",
    label: "船坞料包 · 火晶",
    icon: "mat-fire3",
    price: 4,
    give: { fire3: 2 },
    desc: "两枚火晶。动力炉的炉心就靠它烧起来，浮空群岛里却采不到。",
  },
  {
    id: "dock_pack_hide",
    label: "船坞料包 · 鳞纹硬皮",
    icon: "mat-hide3",
    price: 5,
    give: { hide3: 4 },
    desc: "四张鳞纹硬皮。气囊的外皮要用，浮空群岛没有这种兽。",
  },
  {
    id: "dock_pack_tusk",
    label: "船坞料包 · 巨牙",
    icon: "mat-tusk3",
    price: 4,
    give: { tusk3: 2 },
    desc: "两枚巨牙。锚索的粗索靠它绞出来，只有地下的老兽才长。",
  },
  {
    id: "dock_pack_silk",
    label: "船坞料包 · 天蚕丝",
    icon: "mat-silk3",
    price: 4,
    give: { silk3: 3 },
    desc: "三束天蚕丝。气囊和云帆的里料都要用，雷针蜂身上才缠得多。",
  },
  // 2026-12-28 v2（用户 m08156 C）：3 张云海药水配方，每张**每天限兑 1 次**（当天刷新）。
  // 料包仍然不限次数（它们是浮空群岛唯一补给线，限了会卡死主线）。
  { id: "dock_recipe_soda", label: "云海药水配方 · 云海汽水", icon: "good-potion_sky_soda", price: 2, kind: "recipe", recipeId: "potion_sky_soda", limit: "day", desc: "学一张云海汽水的配方：回精力 30、饱食 6。每天限兑一张。" },
  { id: "dock_recipe_warm", label: "云海药水配方 · 云顶暖身汤", icon: "good-potion_sky_warm", price: 2, kind: "recipe", recipeId: "potion_sky_warm", limit: "day", desc: "学一张云顶暖身汤的配方：回精力 19、饱食 22。每天限兑一张。" },
  { id: "dock_recipe_clear", label: "云海药水配方 · 高空定神剂", icon: "good-potion_sky_clear", price: 3, kind: "recipe", recipeId: "potion_sky_clear", limit: "day", desc: "学一张高空定神剂的配方：回精力 26、心情 13。每天限兑一张。" },
];
