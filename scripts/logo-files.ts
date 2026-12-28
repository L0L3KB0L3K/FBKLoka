// Files for /graficna-podoba (SPEC.md §7.8): public/graficna-podoba/*.svg and *.png, all from the club's vector logo
// (PDF "LOGO - FBK Loka - (končni)", docs/05-znamka.md), nothing redrawn. Made once: run again only when the logo changes
// (node scripts/logo-files.ts).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";

const root = new URL("../", import.meta.url);
const out = new URL("public/graficna-podoba/", root);
const read = (path: string) => readFileSync(new URL(path, root), "utf8");
const paths = (svg: string) => [...svg.matchAll(/<path d="([^"]+)"/g)].map((match) => match[1]);

const light = read("docs/znamka/logo-na-svetlem.svg");
const dark = read("src/assets/logo/logo-na-temnem.svg");
const stamp = read("docs/znamka/logo-stampiljka.svg");

const wrap = (viewBox: string, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">\n<title>FBK Loka</title>\n` +
  `<g transform="matrix(1,0,0,-1,0,1190.5512)" fill-rule="evenodd">\n${body}\n</g>\n</svg>\n`;

// One colour, from the club's stamp version. Its letters are a filled shape with a white shape on top; here the two become
// one path, so the inside is transparent and the logo works on any background (shirts, embroidery).
const [a, l, ball, k, name, line, lineEnd, insideL, insideK, insideA] = paths(stamp);
const stampBox = stamp.match(/viewBox="([^"]+)"/)?.[1];
if (!insideA || !stampBox) throw new Error("docs/znamka/logo-stampiljka.svg does not have the expected 10 paths and a viewBox");
const oneColor = (color: string) =>
  wrap(stampBox, `<path fill="${color}" d="${[a + insideA, l + insideL, ball, k + insideK, name, line, lineEnd].join("")}"/>`);

// The ball alone: the third path of the version for light backgrounds, a circle with the centre 298.7, 931.6 and radius 58.7.
const ballOnly = wrap("240 200.25 117.4 117.4", `<path fill="#fff200" d="${paths(light)[2]}"/>`);

const files: Record<string, { svg: string; width: number }> = {
  "fbk-loka-logotip-svetla-podlaga": { svg: light, width: 2000 },
  "fbk-loka-logotip-temna-podlaga": { svg: dark, width: 2000 },
  "fbk-loka-logotip-crn": { svg: oneColor("#000000"), width: 2000 },
  "fbk-loka-logotip-bel": { svg: oneColor("#ffffff"), width: 2000 },
  "fbk-loka-zogica": { svg: ballOnly, width: 1000 },
};

mkdirSync(out, { recursive: true });
for (const [file, { svg, width }] of Object.entries(files)) {
  writeFileSync(new URL(`${file}.svg`, out), svg);
  const png = await sharp(Buffer.from(svg), { density: 600 }).resize({ width }).png({ compressionLevel: 9 }).toBuffer();
  writeFileSync(new URL(`${file}.png`, out), png);
  const { height } = await sharp(png).metadata();
  console.log(`${file}: ${width} x ${height}, PNG ${Math.round(png.length / 1024)} kB, SVG ${Math.round(svg.length / 1024)} kB`);
}
