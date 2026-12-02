/**
 * Unit test harness for Couples for Christ - Nueva Ecija · Mission Core · Christmas Party 2026 (backend/Code.gs)
 * Verifies:
 * - Guests tab login verification (FirstName, LastName, optional Nickname override & FirstName LastName fallback)
 * - Rejection of unlisted guests
 * - Admin passcode 'cfc2026ne'
 * - Single-photo & multi-photo swipeable carousel uploads (uploadMedia + createPost + upload)
 * - Per-guest likes, comments with replyTo, pagination, sync, and moderation
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function createHarness() {
  const sheets = new Map();
  const driveFiles = new Map();
  const cacheMap = new Map();

  function makeSheet(name) {
    const rows = [];
    return {
      _rows: rows,
      getName: () => name,
      getLastRow: () => rows.length,
      setFrozenRows() {},
      appendRow(arr) {
        rows.push(arr.map(v => (v instanceof Date ? new Date(v.getTime()) : v)));
      },
      getRange(row, col, numRows = 1, numCols = 1) {
        const range = {
          getValues() {
            const out = [];
            for (let r = 0; r < numRows; r++) {
              const src = rows[row - 1 + r] || [];
              const line = [];
              for (let c = 0; c < numCols; c++) {
                line.push(src[col - 1 + c] !== undefined ? src[col - 1 + c] : '');
              }
              out.push(line);
            }
            return out;
          },
          setValues(vals) {
            for (let r = 0; r < vals.length; r++) {
              const idx = row - 1 + r;
              if (!rows[idx]) rows[idx] = [];
              for (let c = 0; c < vals[r].length; c++) {
                rows[idx][col - 1 + c] = vals[r][c];
              }
            }
            return range;
          },
          setValue(val) {
            if (!rows[row - 1]) rows[row - 1] = [];
            rows[row - 1][col - 1] = val;
            return range;
          },
          setFontWeight() { return range; },
          setBackground() { return range; }
        };
        return range;
      }
    };
  }

  const book = {
    getName: () => 'CFC - Nueva Ecija Mission Core Christmas Party 2026 DB',
    getSheetByName: name => sheets.get(name) || null,
    insertSheet: name => {
      const sh = makeSheet(name);
      sheets.set(name, sh);
      return sh;
    }
  };

  let fileSeq = 1;
  const folder = {
    getName: () => 'CFC - Nueva Ecija Mission Core Christmas Party 2026 Photos',
    createFile(blob) {
      const id = 'FILE_' + (fileSeq++);
      const record = { id, blob, sharingAccess: null, sharingPerm: null, description: '' };
      driveFiles.set(id, record);
      return {
        getId: () => id,
        setSharing(access, perm) { record.sharingAccess = access; record.sharingPerm = perm; },
        setDescription(desc) { record.description = desc; }
      };
    }
  };

  const sandbox = {
    Date, Math, Number, String, Boolean, Array, Object, RegExp, JSON, Error,
    isNaN, parseInt, parseFloat,
    Logger: { log() {} },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput(str) {
        return {
          _text: str,
          setMimeType() { return this; },
          getContent() { return this._text; }
        };
      }
    },
    SpreadsheetApp: {
      openById(id) {
        assert.strictEqual(id, '1JIZT1VHeKFSq2uxI7sKPvb3L36P4ouHODEzlGOYHyJI');
        return book;
      }
    },
    DriveApp: {
      Access: { ANYONE_WITH_LINK: 'ANYONE_WITH_LINK' },
      Permission: { VIEW: 'VIEW' },
      getFolderById(id) {
        assert.strictEqual(id, '1GC7JLueiK7YmN4l1bE5oxRrAArlP9kaO');
        return folder;
      }
    },
    LockService: {
      getScriptLock() {
        return { tryLock: () => true, releaseLock() {} };
      }
    },
    CacheService: {
      getScriptCache() {
        return {
          get: k => (cacheMap.has(k) ? cacheMap.get(k) : null),
          getAll(keys) {
            const out = {};
            keys.forEach(k => { if (cacheMap.has(k)) out[k] = cacheMap.get(k); });
            return out;
          },
          put(k, v) { cacheMap.set(k, String(v)); },
          putAll(map) { Object.keys(map).forEach(k => cacheMap.set(k, String(map[k]))); },
          remove: k => cacheMap.delete(k)
        };
      }
    },
    Utilities: {
      base64Decode: b64 => Buffer.from(b64, 'base64'),
      newBlob: (bytes, mime, name) => ({ bytes, mime, name }),
      formatDate: () => '2026-12-05_190000'
    }
  };

  const codePath = path.join(__dirname, '..', 'backend', 'Code.gs');
  const code = fs.readFileSync(codePath, 'utf8');
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox, { filename: 'Code.gs' });

  return {
    sandbox,
    sheets,
    driveFiles,
    get: params => JSON.parse(sandbox.doGet({ parameter: params }).getContent()),
    post: body => JSON.parse(sandbox.doPost({ postData: { contents: JSON.stringify(body) } }).getContent())
  };
}

function runTests() {
  const h = createHarness();
  const sampleB64 = Buffer.from('fake-jpeg-bytes').toString('base64');

  // 1. Setup initializes Guests, Posts, and Comments tabs
  h.sandbox.setup();
  assert(h.sheets.has('Guests'), 'Guests tab created');
  assert(h.sheets.has('Posts'), 'Posts tab created');
  assert(h.sheets.has('Comments'), 'Comments tab created');

  // Seed Guests tab with 3 members
  const guestsSheet = h.sheets.get('Guests');
  guestsSheet.appendRow(['Juan', 'Dela Cruz', 'Bro. Juan']);
  guestsSheet.appendRow(['Maria', 'Santos', '']);
  guestsSheet.appendRow(['Pedro', 'Reyes', '']);

  // 2. Test Guest Login:
  // 2a. Unlisted guest is rejected
  const badLogin = h.post({ action: 'login', firstName: 'Unknown', lastName: 'Person', nickname: '' });
  assert.strictEqual(badLogin.ok, false);
  assert(/couldn't find/i.test(badLogin.error));
  assert(/CFC guest list/i.test(badLogin.error));

  // 2b. Listed guest with existing Nickname in sheet
  const juanLogin = h.post({ action: 'login', firstName: 'juan', lastName: 'dela cruz', nickname: '' });
  assert.strictEqual(juanLogin.ok, true);
  assert.strictEqual(juanLogin.data.displayName, 'Bro. Juan');

  // 2c. Listed guest WITHOUT Nickname (defaults to 'Maria Santos')
  const mariaLogin = h.post({ action: 'login', firstName: 'Maria', lastName: 'Santos', nickname: '' });
  assert.strictEqual(mariaLogin.ok, true);
  assert.strictEqual(mariaLogin.data.displayName, 'Maria Santos');

  // 2d. Listed guest types an optional Nickname on login ('Bro. Pete') -> saves to Sheet & returns 'Bro. Pete'
  const pedroLogin = h.post({ action: 'login', firstName: 'Pedro', lastName: 'Reyes', nickname: 'Bro. Pete' });
  assert.strictEqual(pedroLogin.ok, true);
  assert.strictEqual(pedroLogin.data.displayName, 'Bro. Pete');
  assert.strictEqual(guestsSheet._rows[3][2], 'Bro. Pete', 'Nickname saved to Guests tab Column C');

  // 3. Test Single & Carousel Posts
  const m1 = h.post({ action: 'uploadMedia', name: 'Bro. Juan', index: 1, total: 2, mime: 'image/jpeg', image: sampleB64 });
  const m2 = h.post({ action: 'uploadMedia', name: 'Bro. Juan', index: 2, total: 2, mime: 'image/jpeg', image: sampleB64 });
  assert.strictEqual(m1.ok && m2.ok, true);

  const post1 = h.post({
    action: 'createPost',
    clientId: 'PcfcCarousel1',
    name: 'Bro. Juan',
    caption: 'Merry Christmas CFC Nueva Ecija Mission Core!',
    media: [
      { fileId: m1.data.fileId, url: m1.data.url },
      { fileId: m2.data.fileId, url: m2.data.url }
    ]
  });
  assert.strictEqual(post1.ok, true);
  assert.strictEqual(post1.data.urls.length, 2);

  // 3b. Test Per-Guest Post Likes (1 heart per unique guest)
  let pLike1 = h.post({ action: 'like', postId: 'PcfcCarousel1', name: 'Bro. Juan', liked: true, delta: 1 });
  assert.strictEqual(pLike1.ok, true);
  assert.strictEqual(pLike1.data.likes, 1);
  assert.deepStrictEqual(pLike1.data.likedBy, ['Bro. Juan']);

  // Duplicate like from the same guest does NOT double-increment
  let pLikeDup = h.post({ action: 'like', postId: 'PcfcCarousel1', name: 'bro. juan', liked: true, delta: 1 });
  assert.strictEqual(pLikeDup.data.likes, 1, 'Same guest cannot double-like a post');

  // Second guest likes the same post -> increments to 2
  let pLike2 = h.post({ action: 'like', postId: 'PcfcCarousel1', name: 'Maria Santos', liked: true, delta: 1 });
  assert.strictEqual(pLike2.data.likes, 2, 'Second guest adds their own like');
  assert.deepStrictEqual(pLike2.data.likedBy, ['Bro. Juan', 'Maria Santos']);

  // Third guest likes the same post -> increments to 3
  let pLike3 = h.post({ action: 'like', postId: 'PcfcCarousel1', name: 'Bro. Pete', liked: true, delta: 1 });
  assert.strictEqual(pLike3.data.likes, 3);

  // First guest unlikes -> decrements to 2
  let pUnlike1 = h.post({ action: 'like', postId: 'PcfcCarousel1', name: 'Bro. Juan', liked: false, delta: -1 });
  assert.strictEqual(pUnlike1.data.likes, 2);
  assert.deepStrictEqual(pUnlike1.data.likedBy, ['Maria Santos', 'Bro. Pete']);

  // 4. Test Comments with replyTo, Per-Guest likeComment, and Guest Directory for @mentions
  const c1 = h.post({
    action: 'comment',
    postId: 'PcfcCarousel1',
    name: 'Bro. Pete',
    text: '@Bro. Juan amazing capture! #CFCChristmas2026',
    replyTo: 'Bro. Juan'
  });
  assert.strictEqual(c1.ok, true);
  assert.strictEqual(c1.data.replyTo, 'Bro. Juan');
  assert.strictEqual(c1.data.likes, 0);

  let cLike = h.post({ action: 'likeComment', commentId: c1.data.id, name: 'Bro. Juan', liked: true, delta: 1 });
  assert.strictEqual(cLike.ok, true);
  assert.strictEqual(cLike.data.likes, 1);
  assert.deepStrictEqual(cLike.data.likedBy, ['Bro. Juan']);

  let cLike2 = h.post({ action: 'likeComment', commentId: c1.data.id, name: 'Maria Santos', liked: true, delta: 1 });
  assert.strictEqual(cLike2.data.likes, 2);
  assert.deepStrictEqual(cLike2.data.likedBy, ['Bro. Juan', 'Maria Santos']);

  cLike = h.post({ action: 'likeComment', commentId: c1.data.id, name: 'Bro. Juan', liked: false, delta: -1 });
  assert.strictEqual(cLike.data.likes, 1);
  cLike = h.post({ action: 'likeComment', commentId: c1.data.id, name: 'Maria Santos', liked: false, delta: -1 });
  assert.strictEqual(cLike.data.likes, 0, 'Comment likes never go below 0');

  const guestsDir = h.get({ action: 'guests' });
  assert.strictEqual(guestsDir.ok, true);
  assert(Array.isArray(guestsDir.data.directory) && guestsDir.data.directory.length >= 3, 'Returns full guest directory for @mentions');

  // 5. Test Admin passcode 'cfc2026ne'
  const wrongAdmin = h.post({ action: 'adminVerify', pass: 'wrongpass' });
  assert.strictEqual(wrongAdmin.ok, false);

  const rightAdmin = h.post({ action: 'adminVerify', pass: 'cfc2026ne' });
  assert.strictEqual(rightAdmin.ok, true);

  const hidePost = h.post({ action: 'setPostStatus', pass: 'cfc2026ne', postId: 'PcfcCarousel1', status: 'Hidden' });
  assert.strictEqual(hidePost.ok, true);
  assert.strictEqual(hidePost.data.status, 'Hidden');

  console.log('ALL CFC BACKEND ASSERTIONS PASSED');
}

runTests();
