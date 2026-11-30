import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { convertImage, detectImageType } from "@/server/image";

// 単体テスト：画像の形式判定と変換（テスト仕様書 F-09）

const png = (w: number, h: number) =>
  sharp({ create: { width: w, height: h, channels: 3, background: "#ff2e8a" } })
    .png()
    .toBuffer();

describe("detectImageType", () => {
  it("先頭バイトで PNG・JPEG・WebP を見分ける", async () => {
    const base = sharp({ create: { width: 4, height: 4, channels: 3, background: "#000" } });
    expect(detectImageType(await base.clone().png().toBuffer())?.mimeType).toBe("image/png");
    expect(detectImageType(await base.clone().jpeg().toBuffer())?.mimeType).toBe("image/jpeg");
    expect(detectImageType(await base.clone().webp().toBuffer())?.mimeType).toBe("image/webp");
  });

  it("拡張子だけ画像のファイル（中身が文字・GIF など）は受け付けない", () => {
    expect(detectImageType(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'/>"))).toBeNull();
    expect(detectImageType(new TextEncoder().encode("GIF89a......"))).toBeNull();
    expect(detectImageType(new Uint8Array([0x89, 0x50]))).toBeNull();
  });
});

describe("convertImage", () => {
  it("表示用は長辺1600px、サムネイルは長辺400pxの WebP にし、小さい画像は拡大しない", async () => {
    const big = await convertImage(await png(3200, 1600));
    expect(big).toMatchObject({ width: 3200, height: 1600 });
    expect(await sharp(big.display).metadata()).toMatchObject({ format: "webp", width: 1600, height: 800 });
    expect(await sharp(big.thumb).metadata()).toMatchObject({ format: "webp", width: 400, height: 200 });

    const small = await convertImage(await png(300, 500));
    expect(await sharp(small.display).metadata()).toMatchObject({ width: 300, height: 500 });
    expect(await sharp(small.thumb).metadata()).toMatchObject({ width: 240, height: 400 });
  });

  it("撮影情報（EXIF）は変換後に残さない", async () => {
    const withExif = await sharp(await png(100, 100))
      .jpeg()
      .withExif({ IFD0: { Artist: "secret-name" } })
      .toBuffer();
    expect((await sharp(withExif).metadata()).exif).toBeDefined();
    const { display, thumb } = await convertImage(withExif);
    expect((await sharp(display).metadata()).exif).toBeUndefined();
    expect((await sharp(thumb).metadata()).exif).toBeUndefined();
  });

  it("壊れた画像は例外になる", async () => {
    const broken = (await png(50, 50)).subarray(0, 40);
    await expect(convertImage(broken)).rejects.toThrow();
  });
});
