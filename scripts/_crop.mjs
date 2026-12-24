const sharp = (await import("sharp")).default;
const src = "E:/Other/alchemy-cottage/game/shots/a2.png";
const crops = [
  { name: "_c1.png", left: 330, top: 180, width: 160, height: 60 },
  { name: "_c2.png", left: 240, top: 265, width: 200, height: 60 },
  { name: "_c3.png", left: 1110, top: 640, width: 200, height: 60 },
];
for (const c of crops) {
  await sharp(src).extract({ left: c.left, top: c.top, width: c.width, height: c.height }).resize({ width: c.width * 5, kernel: "nearest" }).toFile("E:/Other/alchemy-cottage/game/shots/" + c.name);
  console.log(c.name, c.width * 5);
}
