"use strict";
globalThis.PickReplay = Object.create(null);

const Poses = (() => {
  const tasks = new Map();
  const source = typeof document === "undefined" ? "" : document.currentScript.src;
  function fetchMotion(key) {
    if (!/^(base|fine|faster|grip|rail|noisy|practice|check)$/.test(key)) {
      throw new RangeError("Unknown replay");
    }
    if (PickReplay[key]) return Promise.resolve(PickReplay[key]);
    if (!tasks.has(key)) {
      const tag = document.createElement("script");
      tag.src = new URL("motion-" + key + ".js", source).href;
      const job = new Promise((resolve, reject) => {
        tag.onload = () => (PickReplay[key] ? resolve(PickReplay[key]) : reject(Error("Bad file")));
        tag.onerror = () => reject(Error("File unavailable"));
        document.head.appendChild(tag);
      });
      tasks.set(key, job);
      job.catch(() => tasks.delete(key));
    }
    return tasks.get(key);
  }

  async function read(group, id) {
    const scene = await fetchMotion(group);
    const timings = scene.timing[id - 1];
    if (!timings) throw new RangeError("No such start");
    const hex = scene.data[id - 1].replaceAll(" ", "");
    if (hex.length % 2 || !/^[0-9a-f]+$/.test(hex)) throw RangeError("Motion bytes");
    const bytes = new Uint8Array(hex.length / 2);
    for (let i = 0; i < bytes.length; ++i) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate"));
    const view = new DataView(await new Response(stream).arrayBuffer());
    let cursor = 0;
    const tracks = timings.map(([end, trigger]) => {
      const n = view.getUint16(cursor, true);
      cursor += 2;
      if (n !== 1 + Math.ceil(end / 20)) throw new RangeError("Frame count");
      const data = new Float64Array(n * 14);
      for (let col = 0; col < 14; ++col) {
        let total = 0;
        for (let i = 0; i < n; ++i) {
          total = ((total + view.getInt16(cursor, true)) << 16) >> 16;
          cursor += 2;
          data[i * 14 + col] = total / (col === 0 ? 5000 : 10000);
        }
      }
      return { end, trigger, data, n };
    });
    if (cursor !== view.byteLength) throw new RangeError("Unread bytes");
    return tracks;
  }

  function at({ end, n, data }, ms) {
    const t = Math.max(0, Math.min(end, ms));
    const idx = Math.min(n - 2, Math.floor(t / 20));
    const pct = (t - idx * 20) / Math.min(20, end - idx * 20);
    const a = idx * 14,
      b = a + 14;
    const flip =
      data[a + 10] * data[b + 10] +
        data[a + 11] * data[b + 11] +
        data[a + 12] * data[b + 12] +
        data[a + 13] * data[b + 13] <
      0;
    const q = new Array(14);
    for (let i = 0; i < 14; ++i)
      q[i] = data[a + i] * (1 - pct) + data[b + i] * pct * (flip && i >= 10 ? -1 : 1);
    const norm = Math.hypot(...q.slice(10));
    if (!(norm > 0.9 && norm < 1.1)) throw new RangeError("Orientation");
    for (let i = 10; i < 14; ++i) q[i] /= norm;
    return q;
  }
  return { read, at };
})();
if (typeof module !== "undefined") module.exports = Poses;
