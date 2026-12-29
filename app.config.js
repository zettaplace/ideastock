/**
 * Expo Dynamic Config
 * GitHub Pages 等のサブパス環境（例: /ideastock）へデプロイする際、
 * 環境変数 EXPO_PUBLIC_BASE_URL が指定されていれば自動で baseUrl に反映します。
 */
module.exports = ({ config }) => {
  const rawBaseUrl = (process.env.EXPO_PUBLIC_BASE_URL || "").trim();
  const normalizedBaseUrl = rawBaseUrl
    ? `/${rawBaseUrl.replace(/^\/+|\/+$/g, "")}`
    : "";

  return {
    ...config,
    experiments: {
      ...(config.experiments || {}),
      ...(normalizedBaseUrl ? { baseUrl: normalizedBaseUrl } : {}),
    },
  };
};
