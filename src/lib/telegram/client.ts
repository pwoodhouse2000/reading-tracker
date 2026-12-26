const TELEGRAM_API = 'https://api.telegram.org';
const MAX_MESSAGE_LENGTH = 4096;

export class TelegramClient {
  private baseUrl: string;

  constructor(botToken: string) {
    this.baseUrl = `${TELEGRAM_API}/bot${botToken}`;
  }

  private async post(method: string, data: Record<string, unknown>): Promise<unknown> {
    const response = await fetch(`${this.baseUrl}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    const result = await response.json();
    if (!result.ok) {
      console.error(`Telegram API error [${method}]:`, result.description);
    }
    return result;
  }

  async sendMessage(
    chatId: string,
    text: string,
    options?: {
      parseMode?: 'Markdown' | 'HTML';
      replyMarkup?: Record<string, unknown>;
    },
  ): Promise<void> {
    const payload: Record<string, unknown> = {
      chat_id: chatId,
      text,
    };
    if (options?.parseMode) payload.parse_mode = options.parseMode;
    if (options?.replyMarkup) payload.reply_markup = options.replyMarkup;

    if (text.length <= MAX_MESSAGE_LENGTH) {
      await this.post('sendMessage', payload);
      return;
    }

    // Split long messages at the last newline before the limit
    for (const chunk of splitMessage(text, MAX_MESSAGE_LENGTH)) {
      await this.post('sendMessage', { ...payload, text: chunk });
    }
  }

  async sendChatAction(chatId: string, action: string = 'typing'): Promise<void> {
    await this.post('sendChatAction', { chat_id: chatId, action });
  }

  async editMessageText(
    chatId: string,
    messageId: number,
    text: string,
    options?: {
      parseMode?: 'Markdown' | 'HTML';
      replyMarkup?: Record<string, unknown>;
    },
  ): Promise<void> {
    const payload: Record<string, unknown> = {
      chat_id: chatId,
      message_id: messageId,
      text,
    };
    if (options?.parseMode) payload.parse_mode = options.parseMode;
    if (options?.replyMarkup) payload.reply_markup = options.replyMarkup;
    await this.post('editMessageText', payload);
  }

  async answerCallbackQuery(
    callbackQueryId: string,
    text?: string,
    showAlert?: boolean,
  ): Promise<void> {
    const payload: Record<string, unknown> = {
      callback_query_id: callbackQueryId,
    };
    if (text) payload.text = text;
    if (showAlert) payload.show_alert = showAlert;
    await this.post('answerCallbackQuery', payload);
  }

  async setWebhook(url: string, secretToken?: string): Promise<unknown> {
    const payload: Record<string, unknown> = { url };
    if (secretToken) payload.secret_token = secretToken;
    return this.post('setWebhook', payload);
  }

  async deleteWebhook(): Promise<unknown> {
    return this.post('deleteWebhook', {});
  }

  static buildInlineKeyboard(
    buttons: Array<Array<{ text: string; callback_data: string }>>,
  ): Record<string, unknown> {
    return { inline_keyboard: buttons };
  }
}

function splitMessage(text: string, maxLength: number): string[] {
  const chunks: string[] = [];
  let remaining = text;

  while (remaining.length > maxLength) {
    let splitIndex = remaining.lastIndexOf('\n', maxLength);
    if (splitIndex === -1 || splitIndex < maxLength / 2) {
      splitIndex = remaining.lastIndexOf(' ', maxLength);
    }
    if (splitIndex === -1 || splitIndex < maxLength / 2) {
      splitIndex = maxLength;
    }
    chunks.push(remaining.slice(0, splitIndex));
    remaining = remaining.slice(splitIndex).trimStart();
  }

  if (remaining.length > 0) {
    chunks.push(remaining);
  }

  return chunks;
}
