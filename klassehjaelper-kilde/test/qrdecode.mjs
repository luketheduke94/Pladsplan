// Læser en QR-kode fra et PNG-billede (bruges af tpakke1)
import fs from "fs";
import { PNG } from "pngjs";
import jsQR from "jsqr";
const png = PNG.sync.read(fs.readFileSync(process.argv[2]));
const r = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
console.log(r ? r.data : "");
