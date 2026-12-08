/* KODAWARI求人 公開画面の設定（本番用）
   ※試作サーバー（server.py）はこのファイルを使わず、自分で作った /config.js を返す。
   本番で公開する前に、下の2つを入れる。
     apiUrl    … 受付Apps Script（gas/受付）のウェブアプリURL（…/exec）
     publicKey … 管理画面の初期設定で表示される公開鍵（人に見られても問題ない）
   公開先でCSPを付ける場合は connect-src に https://script.google.com https://script.googleusercontent.com を足す。 */
window.KJ_CONFIG = {
  apiUrl: "https://script.google.com/macros/s/AKfycbzPn4VhA-zWnG8uAzH3lC1u4Edy7tX_kJBO0U-rD_FZ5lAultJJ8nujaqevuIaeykCO/exec",
  publicKey: "MIIBojANBgkqhkiG9w0BAQEFAAOCAY8AMIIBigKCAYEAyWVsBx18rEfvQltNbiKVdCBMD9WyRGTy2eTYTuIhvH8bpHK4pT9dOBK0TZbwMZZWW6JT9M4BLC3W1Uy6G8nU73Dk1ELv4_9AMZ4Juz3UJyxLfozptLvWoDSKqHDXzqtvDlpxXHb5RefqRHSOqrmqk8IR1Jm8I1nhhPQ2es7Q-FH3auSC9AUSwluCcQIXl1kD_Z_t07WKGuy-36aaxjWa86WEbcW22pkYfXNxHQbjxlwbz3F062DiWZWy6olh3wT7W6PiaRF2hlGqRxgyyVYiF_N56rEcPU0eE3MZizGLw6Q3Zttv4CrSL79sjE7B_3JYildW-Bt7BJH3XsO68vA0Az__RjFYa3utZBRGpuDv7KXhokkgYhz5wWsJvYHy1ZKruegilaO8ZE9gHA7rNkPHratoGhwN3AGSoAlFcpZ_Kz4G2HWuLG5bcid7XzEGvg6MAjJ8d9rmxZ7wbsVWTnLxkmOvVbuV8MvnubkuIA4bn00ePEvWRed6hE-n_niWxX-NAgMBAAE",
  facebookPage: "vietnamtrading",
  links: {
    company: "https://www.vietnamtrading.co.jp/company",
    news: "https://www.vietnamtrading.co.jp/news",
    privacy: "https://www.vietnamtrading.co.jp/privacy",
    contact: "https://www.vietnamtrading.co.jp/contact",
    kodawari: "https://kodawari.vn/",
    facebook: "https://www.facebook.com/vietnamtrading",
    tiktok: "https://www.tiktok.com/@kodawari.jp",
    youtube: "https://www.youtube.com/@yurisawamurachannel"
  }
};
