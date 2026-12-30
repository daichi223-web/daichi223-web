// 「清涼殿・東三条殿を歩く」（先生だけが見る。docs/aruku.md）のファイルを、包む・ひらく。
//
// このリポジトリは公開なので、中身（1つの HTML）は暗号化したものだけを aruku/ に置く。
// 包むのは公開鍵（aruku/public-key.txt）だけでできる。ひらく鍵は Vercel の環境変数 ARUKU_KEY にだけある。
//
// 形：鍵の長さ 2 バイト ＋ AES の鍵を RSA で包んだもの ＋ iv 12 バイト ＋ tag 16 バイト ＋ 本体（gzip した HTML を AES-256-GCM）
import { constants, createCipheriv, createDecipheriv, createHash, createPrivateKey, createPublicKey, privateDecrypt, publicEncrypt, randomBytes, type KeyObject } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";

const RSA = { padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" } as const;

export const sha256 = (b: Buffer): string => createHash("sha256").update(b).digest("hex");

/** 環境変数の文字（PKCS8 を base64 にしたもの）から、ひらく鍵を作る */
export const hirakuKagi = (base64: string): KeyObject => createPrivateKey({ key: Buffer.from(base64, "base64"), format: "der", type: "pkcs8" });

/** ひらく鍵と、置いてある公開鍵が組になっているか */
export function kumiAu(hiraku: KeyObject, pem: string): boolean {
  const der = (k: KeyObject) => k.export({ format: "der", type: "spki" });
  return der(createPublicKey(hiraku)).equals(der(createPublicKey(pem)));
}

export function tsutsumu(html: Buffer, pem: string): Buffer {
  const key = randomBytes(32);
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([c.update(gzipSync(html, { level: 9 })), c.final()]);
  const kagi = publicEncrypt({ key: pem, ...RSA }, key);
  const n = Buffer.alloc(2);
  n.writeUInt16BE(kagi.length);
  return Buffer.concat([n, kagi, iv, c.getAuthTag(), body]);
}

/** 鍵がちがう・中身が変わっているときは投げる */
export function hiraku(file: Buffer, key: KeyObject): Buffer {
  const a = 2 + file.readUInt16BE(0);
  const d = createDecipheriv("aes-256-gcm", privateDecrypt({ key, ...RSA }, file.subarray(2, a)), file.subarray(a, a + 12), { authTagLength: 16 });
  d.setAuthTag(file.subarray(a + 12, a + 28));
  return gunzipSync(Buffer.concat([d.update(file.subarray(a + 28)), d.final()]));
}
