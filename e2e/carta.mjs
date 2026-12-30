import { strict as assert } from "node:assert";
import { preview } from "vite";
import { chromium } from "playwright";

// Dopo npm run build, eseguire con node e2e/carta.mjs
const server = await preview({ preview: { host: "127.0.0.1", port: 5194 } });
let browser;
try {
  browser = await chromium.launch({ channel: process.env.CARTA_BROWSER || undefined, args: ["--enable-unsafe-swiftshader"] });
  const tab = await browser.newPage({ viewport: { width: 1503, height: 902 }, deviceScaleFactor: 1.33, hasTouch: true, isMobile: true });
  const errors = [];
  tab.on("pageerror", e => errors.push(e.message));
  const touch = (x, y) => tab.touchscreen.tap(x, y);
  const check = async n => {
    await tab.waitForTimeout(760);
    assert.equal(await tab.locator("#count").textContent(), n+" – "+(n+1)+" / 8");
    assert.deepEqual(errors, []);
  };
  const drag = async (x, y, end) => {
    await tab.mouse.move(x, y);
    await tab.mouse.down();
    await tab.mouse.move(end, y, { steps: 6 });
    await tab.waitForTimeout(170);
    await tab.mouse.up();
  };
  const url = server.resolvedUrls.local[0];
  await tab.goto(url+"carta-v3.html");
  assert.equal(await tab.locator("#speed").inputValue(), "620");
  assert.equal(await tab.locator("#mode").inputValue(), "v3");
  const remote = x => tab.evaluate(clientX => {
    const target = document.elementFromPoint(clientX, 450);
    target.dispatchEvent(new MouseEvent("click", { clientX, clientY: 450, bubbles: true }));
  }, x);
  assert.equal(await tab.locator("#mode option:checked").textContent(),"Carta V3.1");
  const view = () => tab.screenshot({clip:{x:200,y:90,width:1100,height:690}});
  const before = await view();
  await tab.mouse.move(1410,790);
  await tab.mouse.down();
  await tab.mouse.move(775,670,{steps:8});
  await tab.waitForTimeout(170);
  const held = await view();
  assert.ok(!held.equals(before));
  await tab.waitForTimeout(220);
  assert.ok(held.equals(await view()), "il foglio si muove mentre il dito è fermo");
  await tab.mouse.move(1400,790,{steps:6});
  await tab.mouse.up();
  await check(1);
  await remote(1502);
  assert.ok(await tab.locator("body.turning").count());
  await check(3);
  await remote(1);
  await check(1);
  for (const paper of ["Romanzo", "Classica", "Pergamena"]) {
    await touch(750, 440);
    await tab.locator("#paper").selectOption({ label: paper });
    await touch(1502, 440);
    await check(3);
    await tab.mouse.click(1, 450);
    await check(1);
  }
  await drag(1390, 800, 1160);
  await check(1);
  await drag(1390, 800, 500);
  await check(3);
  await touch(750,440);
  await tab.locator("#theme").selectOption({label:"Notte"});
  await tab.locator("#mode").selectOption("v2");
  assert.ok(await tab.locator("#paper").isDisabled());
  await check(3);
  await touch(140, 400);
  await check(1);
  await tab.goto(url+"carta-v2.html");
  await tab.locator("#speed").selectOption("390");
  assert.ok(await tab.evaluate(() => document.querySelector("footer").getBoundingClientRect().bottom <= 902));
  await drag(1390, 800, 1160);
  await check(1);
  await drag(1390, 800, 500);
  await check(3);
  assert.equal(await tab.locator("header").isVisible(), false);
  await touch(750, 440);
  await tab.locator("#theme").selectOption({ label: "Notte" });
  await tab.locator("#mode").selectOption("v1");
  await check(3);
  await touch(125, 470);
  await check(1);
  await touch(750, 440);
  await tab.locator("#mode").selectOption("v2");
  await touch(1330, 440);
  await check(3);
  await drag(115, 110, 1100);
  await check(1);
  await tab.goto(url+"carta.html");
  await touch(1300, 490);
  await check(3);
  console.log("Carta V3, clic singolo, consistenze, V2, confronto e pagina originale verificati");
} finally {
  await browser?.close();
  await server.close();
}
