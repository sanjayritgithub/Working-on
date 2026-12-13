// Schematic playing surfaces in metres. All venues are illustrative.
export const size = [
  [19, 15],
  [55, 42],
  [63, 47],
  [33, 22],
  [33, 28],
  [14, 12],
  [14, 12],
  [20, 14],
  [13, 11],
  [60, 42],
  [46, 42],
  [27, 19],
];
export function surface(id, box, circle) {
  const chalk = 0xf7f8ed;
  function line(x, z, w, d, y = 0.055, col = chalk) {
    return box(x, y, z, w, 0.055, d, col);
  }
  function court(w, d, color) {
    box(0, -0.1, 0, w, 0.2, d, color);
    for (let side of [-1, 1]) {
      line((w * side) / 2, 0, 0.09, d);
      line(0, (d * side) / 2, w, 0.09);
    }
    line(0, 0, 0.08, d);
  }
  function net(length, h) {
    for (let side of [-1, 1])
      box(0, h / 2, (side * length) / 2, 0.09, h, 0.09, chalk);
    for (let j = 0; j < 10; j++)
      line(0, 0, 0.025, length, h - j * 0.055, j ? 0x233041 : chalk);
  }
  switch (id) {
    case 0:
      court(18, 9, 0xdd7743);
      net(10, 2.43);
      for (let i of [-3, 3]) line(i, 0, 0.06, 9);
      break;
    case 1:
    case 2: {
      let rugby = id === 2,
        w = rugby ? 99 : 90,
        d = rugby ? 62 : 54;
      court(w, d, rugby ? 0x2b9153 : 0x2878ca);
      for (let side of [-1, 1]) {
        line(side * w * 0.25, 0, 0.15, d);
        if (rugby) {
          for (let z of [-3, 3])
            box((side * w) / 2, 5, z, 0.25, 10, 0.25, chalk);
          line((side * w) / 2, 0, 0.3, 6, 3);
        } else {
          box((side * w) / 2, 1, 0, 0.2, 2, 4, chalk);
          line(side * (w / 2 - 6), 0, 0.15, 13);
        }
      }
      break;
    }
    case 3:
      box(0, -0.1, 0, 50, 0.2, 25, 0x1388d5);
      for (let j = 0; j <= 10; j++) {
        line(0, -12.5 + j * 2.5, 50, 0.12, 0.08, j % 2 ? 0xffcb50 : chalk);
        if (j < 10)
          for (let side of [-1, 1])
            box(side * 25, 0.28, -11.25 + j * 2.5, 1, 0.6, 0.8, chalk);
      }
      break;
    case 4:
      box(0, -0.13, 0, 47, 0.22, 34, 0x469954);
      circle(0, 0, 18, 12);
      box(6, 1.55, 0, 0.1, 3.1, 0.1, chalk);
      box(6.7, 2.8, 0, 1.45, 0.7, 0.06, 0xff345c);
      for (let j = 0; j < 14; j++)
        box(j - 11, 0.02, 7 + Math.sin(j * 0.4), 1.3, 0.1, 3, 0xead69a);
      break;
    case 5:
      box(0, 0.25, 0, 7, 0.65, 7, 0x3555be);
      for (let x of [-3, 3])
        for (let z of [-3, 3])
          box(x, 1.25, z, 0.22, 1.5, 0.22, x > 0 ? 0xff4d51 : chalk);
      for (let h of [1, 1.35, 1.7])
        for (let j of [-3, 3]) {
          line(j, 0, 0.05, 6, h);
          line(0, j, 6, 0.05, h);
        }
      break;
    case 6:
      box(0, 0, 0, 13, 0.16, 13, 0x2551ae);
      for (let i = 0; i < 9; i++) circle(0, 0, 4 + i * 0.08, 4 + i * 0.08, 0.1);
      circle(0, 0, 1, 1, 0.1);
      break;
    case 7:
      box(0, 0.27, 0, 23, 0.55, 10, 0x38355e);
      for (let side of [-1, 1]) {
        box(side * 5, 1, 0, 8, 1, 1.5, 0x332747);
        for (let i = -2; i <= 2; i++)
          box(
            side * 5 + i * 1.5,
            1.9,
            0,
            1,
            0.7,
            0.18,
            side > 0 ? 0x39c9ff : 0xff3980,
          );
        box(side * 6, 3.5, -4, 10, 5, 0.3, side > 0 ? 0x2839ac : 0xa92d70);
      }
      break;
    case 8:
      box(0, 0.37, 0, 8, 0.75, 4, 0x195b83);
      for (let side of [-2, 2]) line(0, side, 8, 0.06, 0.77);
      net(4, 0.95);
      break;
    case 9:
      box(0, 0, 0, 76, 0.12, 30, 0x339855);
      for (let i = 0; i < 34; i++)
        circle(0, 0, 41 + i * 0.35, 23 + i * 0.35, 0.12);
      for (let i = 0; i < 9; i++)
        circle(0, 0, 41 + i * 1.4, 23 + i * 1.4, 0.14);
      break;
    case 10:
      box(0, -0.1, 0, 65, 0.2, 56, 0x339750);
      line(0, 0, 24, 24, 0.05, 0xbb7845).rotation.y = Math.PI / 4;
      for (let j = 0; j < 4; j++)
        line(
          17 * Math.cos((j * Math.PI) / 2),
          17 * Math.sin((j * Math.PI) / 2),
          1.4,
          1.4,
          0.1,
        );
      circle(0, 0, 3, 3, 0.12);
      break;
    case 11:
      court(40, 20, 0x228cbb);
      for (let j of [-1, 1]) {
        box(j * 20, 1, 0, 0.16, 2, 3, chalk);
        line(14 * j, 0, 0.1, 11);
      }
      break;
  }
}
