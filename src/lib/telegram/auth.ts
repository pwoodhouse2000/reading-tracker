export function isAuthorizedChat(chatId: string | number): boolean {
  const allowedChatId = process.env.TELEGRAM_CHAT_ID;
  if (!allowedChatId) {
    console.error('TELEGRAM_CHAT_ID not configured');
    return false;
  }
  return String(chatId) === String(allowedChatId);
}

export function verifyWebhookSecret(headerValue: string | null): boolean {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret) return true;
  return headerValue === secret;
}
