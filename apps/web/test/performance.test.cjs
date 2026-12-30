const assert = require("node:assert/strict");
const test = require("node:test");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { LazyImage } = require("../src/components/ui/lazy-image");
const { prepareImage } = require("../src/hooks/use-image-upload");
const { SearchInput } = require("../src/superadmin/components/ui/input");

test("SearchInput draft coalesces typing and flushes Enter and clear", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const values = [];
  let input, clear;
  // Invoke the React handlers attached to the controlled field and clear button.
  function Probe() {
    const view = SearchInput({ value: "initial", onChange: value => values.push(value), debounceMs: 300 });
    const [, field, button] = view.props.children;
    input = field.props;
    clear = button.props.onClick;
    return view;
  }
  renderToStaticMarkup(React.createElement(Probe));
  const type = value => {
    const target = { value };
    input.onChange({ target, currentTarget: target });
  };
  type("a");
  t.mock.timers.tick(250);
  type("ab");
  t.mock.timers.tick(299);
  assert.deepEqual(values, []);
  t.mock.timers.tick(1);
  assert.deepEqual(values, ["ab"]);
  type("abc");
  input.onKeyDown({ key: "Enter", nativeEvent: {} });
  type("abcd");
  clear();
  t.mock.timers.tick(500);
  assert.deepEqual(values, ["ab", "abc", ""]);
});

test("lazy loading and asynchronous decoding with priority support", () => {
  const html = priority => renderToStaticMarkup(React.createElement(LazyImage, {
    src: "/sample.webp", width: 48, height: 48, alt: "Voter", priority,
  }));
  assert.match(html(false), /loading="lazy"/);
  assert.match(html(false), /decoding="async"/);
  assert.match(html(true), /loading="eager"/);
  assert.match(html(true), /fetchPriority="high"/i);
});

test("prepareImage scales, releases bitmaps and preserves special formats", async () => {
  const png = new File(["png-data"], "logo.png", { type: "image/png" });
  const pdf = new File(["%PDF-"], "card.pdf", { type: "application/pdf" });
  assert.equal(await prepareImage(png, 512, true), png);
  assert.equal(await prepareImage(pdf, 512, false), pdf);
  assert.equal(await prepareImage(png, 512, false), png);
  let closed = false;
  const canvas = {
    getContext: () => ({ drawImage() {} }),
    toBlob: callback => callback(new Blob(["webp"], { type: "image/webp" })),
  };
  global.createImageBitmap = async () => ({ width: 1024, height: 512, close: () => { closed = true; } });
  global.document = { createElement: () => canvas };
  try {
    const result = await prepareImage(png, 512, false);
    assert.equal(result.name, "logo.webp");
    assert.equal(result.type, "image/webp");
    assert.deepEqual([canvas.width, canvas.height], [512, 256]);
    assert.equal(closed, true);
  } finally {
    delete global.document;
    delete global.createImageBitmap;
  }
});
