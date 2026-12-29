import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent, validateWidgetImage } from '@gladysassistant/integration-sdk';
import { batteryStatesOf, buildBatteryDevice, buildDevice, flowsOf, statesOf, widgetContent } from '../src/flux.js';
import { labelsOf, periodsPerLoop, pictureKey } from '../src/picture.js';
import sharp from 'sharp';
import { dailyWidget } from '../src/daily-widget.js';
import { renderPicture } from '../src/render.js';

const sample = {
  ok: true,
  production: { watts: 816, changedAt: new Date().toISOString() },
  grid: { watts: -600, changedAt: new Date().toISOString() },
  battery: { kwh: 123.456 },
  today: { date: '2026-10-24', injectedKwh: 3.4567, drawnKwh: 0.8 },
};

test('the flows of the real reading: 816 W produced, 600 W injected', () => {
  const f = flowsOf(sample);
  assert.deepEqual(
    [f.production, f.consumption, f.solarToHome, f.charge, f.discharge, f.remaining, f.selfConsumption],
    [816, 216, 216, 600, 0, 123.46, 26],
  );
  const night = flowsOf({ ...sample, production: { watts: 0 }, grid: { watts: 450 } });
  assert.deepEqual([night.consumption, night.discharge, night.charge, night.selfConsumption], [450, 450, 0, null]);
});

test('the device and its states', () => {
  assert.equal(buildDevice('ext:x:house:main').features.length, 7);
  assert.equal(statesOf('ext:x:house:main', flowsOf(sample)).length, 7);
});

test('the labels and the key follow what the picture shows', () => {
  const f = flowsOf(sample);
  const now = new Date('2026-10-24T10:52:00Z');
  const L = labelsOf(f, { now });
  assert.deepEqual([L.sun, L.home, L.sb, L.bh, L.injection, L.fromBattery, L.auto, L.time], ['816 W', '216 W', '600 W', '', '600 W', '0 W', '26 %', '12:52']);
  assert.notEqual(pictureKey(f, 'dark', L), pictureKey(f, 'light', L));
  assert.equal(periodsPerLoop(0), 0);
  assert.ok(periodsPerLoop(3000) > periodsPerLoop(200));
});

test('the animated picture and the widget pass the core rules', async () => {
  const f = flowsOf(sample);
  for (const theme of ['dark', 'light']) {
    const b64 = await renderPicture(f, { theme, labels: labelsOf(f) });
    assert.equal(Buffer.from(b64, 'base64').toString('ascii', 12, 16), 'VP8X', 'animated WebP');
    assert.deepEqual(validateWidgetImage(b64), []);
  }
  const still = flowsOf({ ...sample, production: { watts: 0 }, grid: { watts: 0 } });
  assert.deepEqual(validateWidgetImage(await renderPicture(still, { theme: 'dark', labels: labelsOf(still) })), []);
  for (const content of [
    widgetContent({ flows: f, imageKey: 'flux-abc', pageUrl: 'https://flux.lan', error: 'timeout' }),
    widgetContent({ flows: f, imageKey: 'flux-abc' }),
    widgetContent({ flows: null, error: 'refused' }),
  ]) {
    assert.deepEqual(validateWidgetContent(content), []);
  }
});

test('the virtual battery device: the energy of the day', () => {
  const d = buildBatteryDevice('ext:x:battery:urban-solar');
  assert.equal(d.features.length, 2);
  assert.deepEqual(
    batteryStatesOf('ext:x:battery:urban-solar', flowsOf(sample)).map((s) => s.state),
    [3.457, 0.8],
  );
  assert.deepEqual(batteryStatesOf('ext:x:battery:urban-solar', flowsOf({ ...sample, today: undefined })), []);
});

test('every combination of flows gives a decodable picture under the limit', async () => {
  for (const [production, grid] of [[0, 4080], [3150, -2100], [816, 650], [5200, -5200], [0, 0]]) {
    const f = flowsOf({ ...sample, production: { watts: production }, grid: { watts: grid } });
    const b64 = await renderPicture(f, { theme: 'light', labels: labelsOf(f) });
    assert.deepEqual(validateWidgetImage(b64), []);
    const image = sharp(Buffer.from(b64, 'base64'), { animated: true });
    const meta = await image.metadata();
    assert.deepEqual([meta.width, meta.pageHeight ?? meta.height, meta.pages ?? 1], [1600, 900, production || grid ? 16 : 1]);
    await image.raw().toBuffer();
  }
});

test('the daily widget passes the core rules', () => {
  const day = { productionKwh: 3.05, consumptionKwh: 14.34, batteryKwh: 6734.43, estimated: true, coverage: 54, date: '2026-12-29' };
  assert.deepEqual(validateWidgetContent(dailyWidget(day)), []);
  assert.deepEqual(validateWidgetContent(dailyWidget(null, true)), []);
});
