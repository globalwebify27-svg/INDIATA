import sharp from "sharp";
import { StorageFile } from "./storage.provider";
import { StorageService } from "./storage.service";
import { hasValidKycDocumentSignature } from "../../common/utils/distributor-kyc.util";

describe("StorageService.upload", () => {
  const upload = jest.fn(async (file: StorageFile) => ({
    provider: "local", key: file.originalName, url: "/uploads/" + file.originalName,
    bytes: file.buffer.length, mimeType: file.mimeType,
  }));
  const storage = new StorageService();
  Object.assign(storage, { provider: { upload } });
  const file = (buffer: Buffer, mimetype: string) => ({ originalname: "sample.png", buffer, size: buffer.length, mimetype });

  it.each(["png", "jpeg"] as const)("converts %s and bounds avatar dimensions", async format => {
    const image = await sharp({ create: { width: 1024, height: 32, channels: 3, background: "#123456" } })
      .toFormat(format).toBuffer();
    const result = await storage.upload(file(image, "image/" + format), "orgs/one/voters");
    const { buffer, originalName } = upload.mock.calls.at(-1)![0];
    expect(originalName).toBe("sample.webp");
    expect(result.mimeType).toBe("image/webp");
    expect(buffer.toString("ascii", 0, 12)).toMatch(/^RIFF[\s\S]{4}WEBP$/);
    expect(hasValidKycDocumentSignature(buffer, result.mimeType)).toBe(true);
    expect(await sharp(buffer).metadata()).toMatchObject({ format: "webp", width: 512, height: 16 });
  });

  it("preserves PDF and opt-out bytes and rejects invalid signatures", async () => {
    const pdf = Buffer.from("%PDF-1.4\n%%EOF");
    await storage.upload(file(pdf, "application/pdf"), "distributors/one/kyc");
    expect(upload.mock.calls.at(-1)![0]).toMatchObject({ buffer: pdf, mimeType: "application/pdf" });
    const png = await sharp({ create: { width: 2, height: 2, channels: 3, background: "black" } }).png().toBuffer();
    await storage.upload(file(png, "image/png"), "orgs/one/branding", { preserveFormat: true });
    expect(upload.mock.calls.at(-1)![0]).toMatchObject({ buffer: png, mimeType: "image/png" });
    await expect(storage.upload(file(pdf, "image/png"), "orgs/one/branding", { preserveFormat: true })).rejects.toThrow();
    await expect(storage.upload(file(pdf, "application/pdf"), "orgs/one/branding")).rejects.toThrow();
  });
});
