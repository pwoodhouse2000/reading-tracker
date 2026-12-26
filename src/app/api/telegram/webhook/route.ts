import { NextRequest, NextResponse } from 'next/server';
import { TelegramClient } from '@/lib/telegram/client';
import { ReadingAgentService } from '@/lib/telegram/agent';
import { isAuthorizedChat, verifyWebhookSecret } from '@/lib/telegram/auth';
import { prisma } from '@/lib/prisma';
import type { TelegramUpdate } from '@/lib/telegram/types';
import { decodeCallback } from '@/lib/telegram/types';

export async function POST(request: NextRequest) {
  const secretHeader = request.headers.get('x-telegram-bot-api-secret-token');
  if (!verifyWebhookSecret(secretHeader)) {
    console.warn('Invalid Telegram webhook secret');
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  let update: TelegramUpdate;
  try {
    update = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  if (!botToken) {
    console.error('TELEGRAM_BOT_TOKEN not configured');
    return NextResponse.json(
      { error: 'Bot not configured' },
      { status: 503 },
    );
  }

  const telegram = new TelegramClient(botToken);

  // Handle text messages
  if (update.message?.text) {
    const chatId = String(update.message.chat.id);

    if (!isAuthorizedChat(chatId)) {
      console.warn('Message from unauthorized chat:', chatId);
      return NextResponse.json({ status: 'ignored' });
    }

    try {
      await telegram.sendChatAction(chatId, 'typing');

      const userText = update.message.text;

      // Handle /clear command
      if (userText === '/clear') {
        await prisma.conversationMessage.deleteMany({ where: { chatId } });
        await telegram.sendMessage(chatId, 'Conversation history cleared.');
        return NextResponse.json({ status: 'ok' });
      }

      // Handle /start command
      if (userText === '/start') {
        await telegram.sendMessage(
          chatId,
          'Welcome to Reading Tracker Bot!\n\n' +
            'I can help you manage your reading library. Try:\n' +
            '- "Search for Atomic Habits"\n' +
            '- "What am I reading?"\n' +
            '- "Show my stats"\n' +
            '- "I finished Project Hail Mary, 5 stars"\n\n' +
            'Just chat naturally!',
        );
        return NextResponse.json({ status: 'ok' });
      }

      // Process through Claude agent
      const agent = new ReadingAgentService();
      const response = await agent.handleMessage(chatId, userText);
      await telegram.sendMessage(chatId, response, {
        parseMode: 'Markdown',
      });
    } catch (error) {
      console.error('Failed to handle message:', error);
      try {
        await telegram.sendMessage(
          chatId,
          'Sorry, something went wrong. Please try again.',
        );
      } catch {
        // Ignore send failure
      }
    }
  }

  // Handle callback queries (inline button presses)
  if (update.callback_query) {
    const callback = update.callback_query;
    const chatId = callback.message
      ? String(callback.message.chat.id)
      : null;

    if (chatId && isAuthorizedChat(chatId)) {
      try {
        const { action, bookId } = decodeCallback(callback.data);
        const agent = new ReadingAgentService();

        let result: string;
        switch (action) {
          case 'start':
            result = await agent.handleMessage(
              chatId,
              `Start reading the book with ID ${bookId}`,
            );
            break;
          case 'finish':
            result = await agent.handleMessage(
              chatId,
              `I finished the book with ID ${bookId}`,
            );
            break;
          default:
            result = await agent.handleMessage(
              chatId,
              `${action} the book with ID ${bookId}`,
            );
        }

        if (callback.message) {
          await telegram.sendMessage(chatId, result, {
            parseMode: 'Markdown',
          });
        }

        await telegram.answerCallbackQuery(callback.id, 'Done!');
      } catch (error) {
        console.error('Failed to handle callback:', error);
        await telegram.answerCallbackQuery(
          callback.id,
          'Action failed',
          true,
        );
      }
    }
  }

  return NextResponse.json({ status: 'ok' });
}
