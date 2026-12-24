import { Injectable, ServiceUnavailableException, BadGatewayException } from '@nestjs/common';

type Turn = { role: 'user' | 'assistant'; content: string };

@Injectable()
export class AssistantService {
  async reply(userId: string, message: string, history: Turn[]) {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) throw new ServiceUnavailableException('Assistant is not configured: OPENAI_API_KEY is missing');
    const model = process.env.OPENAI_MODEL || 'gpt-4.1-mini';
    const input = [
      { role: 'system', content: 'You are NEXA AI, a helpful Arabic-first assistant. Reply naturally in the user language. You cannot directly control the device; explain actions clearly and never claim an action was performed unless the app confirms it.' },
      ...history.map((turn) => ({ role: turn.role, content: turn.content })),
      { role: 'user', content: message },
    ];
    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, input, metadata: { user_id: userId } }),
      signal: AbortSignal.timeout(30000),
    }).catch(() => null);
    if (!response) throw new BadGatewayException('Could not reach the AI provider');
    const data: any = await response.json().catch(() => ({}));
    if (!response.ok) throw new BadGatewayException(data?.error?.message || 'AI provider request failed');
    const text = typeof data.output_text === 'string' ? data.output_text :
      (data.output || []).flatMap((item: any) => item.content || [])
        .filter((part: any) => part.type === 'output_text')
        .map((part: any) => part.text).join('\n');
    if (!text) throw new BadGatewayException('AI provider returned an empty response');
    return { reply: text, model, conversationId: data.id };
  }
}
