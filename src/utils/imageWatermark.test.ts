import test from 'node:test';
import assert from 'node:assert/strict';
import { computeWatermarkLayout } from './imageWatermark';

test('computeWatermarkLayout scales cleanly and stays anchored in bottom-right corner', () => {
  for (const [w, h] of [
    [512, 512],
    [768, 768],
    [1024, 1024],
  ]) {
    const layout = computeWatermarkLayout(w, h);

    assert.ok(layout.x > w * 0.62, `badge x should sit in right corner for ${w}x${h}`);
    assert.ok(layout.y > h * 0.88, `badge y should sit near bottom edge for ${w}x${h}`);
    assert.equal(layout.x + layout.width + layout.margin, w);
    assert.equal(layout.y + layout.height + layout.margin, h);
    assert.ok(layout.width >= w * 0.27, `badge width covers upstream watermark at ${w}x${h}`);
    assert.ok(layout.iconX >= layout.x + layout.paddingX);
    assert.ok(layout.textX > layout.iconX + layout.iconSize);
    assert.ok(layout.textX < layout.x + layout.width);
  }
});
