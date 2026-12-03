// Real Phoenix wallets found through public liquidation fills (perp-api.phoenix.trade, 3 Dec 2026).
export const DEMO_CASES = [
  { wallet: "Wiigm7xxzuE3GdeeFvCpFDDxF6PdaysU4mAA2C1i2M8", pos: "1-476932055-140-7", label: "SOL long", loss: "−$221.97", net: -221.97 },
  { wallet: "CosKT9iDPercnmei3deVep85cyHVW2Ltrq2gekFnuVyh", pos: "4759-476281853-111-18", label: "NVDA long", loss: "−$16.03", net: -16.03 },
  { wallet: "4ng4mJcYdQ3Xkc1qiVYe9gouBTsEw1K5KCHFMDhqvtMz", pos: "1859-421255266-885-12", label: "SUI long", loss: "−$132.25", net: -132.25 },
];
export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");
export const REPO_URL = "https://github.com/yohunshadow/liq-autopsy";
