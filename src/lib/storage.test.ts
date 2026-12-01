import { describe, expect, it } from "vitest";

import { detectImageMimeType } from "./storage";

const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0x00]);
const gif = Buffer.from("GIF89a", "ascii");
const webp = Buffer.from("RIFF1234WEBP", "ascii");

describe("image signature detection", () => {
  it("detects supported image formats from bytes", () => {
    expect(detectImageMimeType(png)).toBe("image/png");
    expect(detectImageMimeType(jpeg)).toBe("image/jpeg");
    expect(detectImageMimeType(gif)).toBe("image/gif");
    expect(detectImageMimeType(webp)).toBe("image/webp");
  });

  it("rejects files without a supported signature", () => {
    expect(detectImageMimeType(Buffer.from("<html>not an image</html>"))).toBeNull();
    expect(detectImageMimeType(Buffer.alloc(0))).toBeNull();
  });
});
