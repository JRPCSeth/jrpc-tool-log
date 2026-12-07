const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Store } = require('../store');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'toollog-'));
  const a = new Store(dir); await a.ensure();
  const b = new Store(dir); // a second PC looking at the same folder

  const id = await a.saveTool(null, { name: 'Rotary hammer', status: 'in', updated: 1 });
  let r = await b.load();
  assert.strictEqual(r.tools.length, 1);
  assert.strictEqual(r.tools[0].name, 'Rotary hammer');
  const sig1 = r.sig;

  await a.saveTool(id, { ...r.tools[0], status: 'out', out: { person: 'Mike', location: 'Site 12' }, updated: 2 });
  await a.addLog({ toolId: id, type: 'out', person: 'Mike', at: 100 });
  await a.addLog({ toolId: id, type: 'in', person: 'Mike', at: 200 });
  r = await b.load();
  assert.notStrictEqual(r.sig, sig1);
  assert.strictEqual(r.tools[0].status, 'out');
  assert.strictEqual(r.tools[0].id, id);
  assert.deepStrictEqual(r.log.map((l) => l.at), [200, 100], 'log is newest first');

  // half-written / foreign files are ignored
  fs.writeFileSync(path.join(dir, 'log', 'broken.json'), '{"at":');
  fs.writeFileSync(path.join(dir, 'tools', 'x.json.123.tmp'), '{}');
  r = await b.load();
  assert.strictEqual(r.log.length, 2);
  assert.strictEqual(r.tools.length, 1);

  const ph = await a.savePhoto(new Uint8Array([1, 2, 3]).buffer, 'image/jpeg');
  assert.ok(fs.existsSync(b.photoPath(ph)));
  assert.strictEqual(b.photoPath('../secret.jpg'), null);
  await assert.rejects(a.savePhoto(new ArrayBuffer(1), 'text/html'));
  await assert.rejects(a.saveTool('../evil', {}));

  await a.deleteTool(id);
  r = await b.load();
  assert.strictEqual(r.tools.length, 0);
  assert.strictEqual(r.log.length, 2, 'history survives a delete');

  fs.rmSync(dir, { recursive: true });
  await assert.rejects(b.load(), /can’t be reached/);
  console.log('store tests passed');
})().catch((e) => { console.error(e); process.exit(1); });
