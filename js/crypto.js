/* 応募内容をブラウザの中で暗号化する（Web Crypto API）。
   - 毎回ランダムなAES-256-GCM鍵で本文を暗号化し、その鍵を管理者の公開鍵(RSA-OAEP/SHA-256)で包む
   - 応募IDと求人IDを「追加認証データ」に入れるので、暗号文を別の行に貼り替えると復号に失敗する
   - 秘密鍵はこのサイトにも受付サーバーにも無い。復号できるのは管理用Apps Scriptで合言葉を入れた管理者だけ
   形式: "v1." + 包んだ鍵 + "." + IV + "." + 暗号文   （各Base64URL） */
(function () {
  "use strict";
  const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const fromB64 = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

  let pubKeyPromise = null;
  function publicKey() {
    const spki = (window.KJ_CONFIG || {}).publicKey;
    if (!spki) return Promise.reject(new Error("no-public-key"));
    if (!pubKeyPromise) {
      pubKeyPromise = crypto.subtle.importKey("spki", fromB64(spki), { name: "RSA-OAEP", hash: "SHA-256" }, false, ["wrapKey"]);
    }
    return pubKeyPromise;
  }

  async function seal(obj, aad) {
    const pub = await publicKey();
    const aes = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt"]);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = new TextEncoder().encode(JSON.stringify(obj));
    const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: new TextEncoder().encode(aad) }, aes, data);
    const wrapped = await crypto.subtle.wrapKey("raw", aes, pub, { name: "RSA-OAEP" });
    return ["v1", b64u(wrapped), b64u(iv), b64u(ct)].join(".");
  }

  /* 応募ID：K-xxxxxx（紛らわしい文字 0/O/1/I/L を使わない） */
  function newApplyId() {
    const A = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
    const r = crypto.getRandomValues(new Uint8Array(6));
    return "K-" + Array.from(r, (x) => A[x % A.length]).join("");
  }

  window.KJ_CRYPTO = { seal, newApplyId, ready: () => publicKey().then(() => true, () => false) };
})();
