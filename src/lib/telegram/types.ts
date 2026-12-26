export interface TelegramUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
}

export interface TelegramChat {
  id: number;
  type: string;
}

export interface TelegramMessage {
  message_id: number;
  chat: TelegramChat;
  from?: TelegramUser;
  text?: string;
  date: number;
}

export interface TelegramCallbackQuery {
  id: string;
  from: TelegramUser;
  message?: TelegramMessage;
  data: string;
}

export interface TelegramUpdate {
  update_id: number;
  message?: TelegramMessage;
  callback_query?: TelegramCallbackQuery;
}

export interface CallbackData {
  action: string;
  bookId: string;
}

export function encodeCallback(action: string, bookId: string): string {
  return `${action}:${bookId}`;
}

export function decodeCallback(data: string): CallbackData {
  const [action, ...rest] = data.split(':');
  return { action, bookId: rest.join(':') };
}
