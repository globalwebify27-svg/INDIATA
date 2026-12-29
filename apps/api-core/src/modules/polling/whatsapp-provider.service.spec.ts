import { WhatsappProviderService } from "./whatsapp-provider.service";

describe("WhatsApp slip provider", () => {
  const client = new WhatsappProviderService();
  const original = process.env;

  beforeEach(() => {
    process.env = {
      ...original,
      WHATSAPP_PROVIDER: "META_CLOUD",
      WHATSAPP_API_URL: "https://example.invalid",
      WHATSAPP_ACCESS_TOKEN: "unit-test",
      WHATSAPP_PHONE_NUMBER_ID: "test-sender",
    };
  });

  afterEach(() => {
    jest.restoreAllMocks();
    process.env = original;
  });

  it("sends the preview as text and requires a message ID", async () => {
    const post = jest.spyOn(global, "fetch")
      .mockResolvedValueOnce(Response.json({}))
      .mockResolvedValueOnce(Response.json({ messages: [{ id: "receipt" }] }));
    await expect(client.sendSlip("9000000000", "Slip preview", null)).resolves.toMatchObject({ confirmed: false });
    await expect(client.sendSlip("9000000000", "Slip preview", null)).resolves.toMatchObject({ confirmed: true });
    const payload = JSON.parse(String(post.mock.calls[1]![1]?.body));
    expect(payload).toMatchObject({ type: "text", text: { body: "Slip preview" } });
    expect(payload).not.toHaveProperty("metadata");
  });

  it("uploads a PNG and sends its media ID with the preview caption", async () => {
    const post = jest.spyOn(global, "fetch")
      .mockResolvedValueOnce(Response.json({ id: "media-id" }))
      .mockResolvedValueOnce(Response.json({ messages: [{ id: "receipt" }] }));
    const png = "data:image/png;base64,iVBORw0KGgo=";
    await expect(client.sendSlip("9000000000", "Caption", null, png)).resolves.toMatchObject({ confirmed: true });
    expect(post.mock.calls[0]![1]?.body).toBeInstanceOf(FormData);
    expect(JSON.parse(String(post.mock.calls[1]![1]?.body))).toMatchObject({
      type: "image", image: { id: "media-id", caption: "Caption" },
    });
  });
});
