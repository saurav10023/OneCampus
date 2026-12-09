const cleanUrl = (v) =>
  String(v || '')
    .trim()
    .replace(/\/+$/, '');

export const ENV = {
  API_URL: cleanUrl(process.env.API_URL),
  RENDER_API_URL: cleanUrl(process.env.RENDER_API_URL),
  LOCAL_API_URL: cleanUrl(process.env.LOCAL_API_URL),
  ANDROID_EMULATOR_API_URL: cleanUrl(process.env.ANDROID_EMULATOR_API_URL),
  GEMINI_API_URL: cleanUrl(process.env.GEMINI_API_URL),
  GEMINI_API_KEY: String(process.env.GEMINI_API_KEY || '').trim(),
  WHATSAPP_NUMBER: String(process.env.WHATSAPP_NUMBER || '').trim(),
  WHATSAPP_DISPLAY: String(process.env.WHATSAPP_DISPLAY || '').trim(),
};
