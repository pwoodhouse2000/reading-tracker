import { NextRequest, NextResponse } from 'next/server';
import { TelegramClient } from '@/lib/telegram/client';
import { requireAuth } from '@/lib/auth-guard';

export async function POST(request: NextRequest) {
  const authError = await requireAuth();
  if (authError) return authError;

  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  if (!botToken) {
    return NextResponse.json(
      { error: 'TELEGRAM_BOT_TOKEN not configured' },
      { status: 503 },
    );
  }

  try {
    const { url } = await request.json();
    if (!url) {
      return NextResponse.json({ error: 'URL is required' }, { status: 400 });
    }

    const telegram = new TelegramClient(botToken);
    const webhookUrl = `${url}/api/telegram/webhook`;
    const result = await telegram.setWebhook(
      webhookUrl,
      process.env.TELEGRAM_WEBHOOK_SECRET,
    );

    return NextResponse.json({ success: true, webhookUrl, result });
  } catch (error) {
    console.error('Failed to set webhook:', error);
    return NextResponse.json(
      { error: 'Failed to set webhook' },
      { status: 500 },
    );
  }
}

export async function DELETE() {
  const authError = await requireAuth();
  if (authError) return authError;

  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  if (!botToken) {
    return NextResponse.json(
      { error: 'TELEGRAM_BOT_TOKEN not configured' },
      { status: 503 },
    );
  }

  try {
    const telegram = new TelegramClient(botToken);
    const result = await telegram.deleteWebhook();
    return NextResponse.json({ success: true, result });
  } catch (error) {
    console.error('Failed to delete webhook:', error);
    return NextResponse.json(
      { error: 'Failed to delete webhook' },
      { status: 500 },
    );
  }
}
