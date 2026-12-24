import { BadRequestException, Body, Controller, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AssistantService } from './assistant.service';

type ChatRequest = Request & { user: { id: string } };

@Controller('assistant')
@UseGuards(JwtAuthGuard)
export class AssistantController {
  constructor(private readonly assistant: AssistantService) {}

  @Post('chat')
  chat(@Req() req: ChatRequest, @Body() body: { message?: string; history?: Array<{ role: 'user' | 'assistant'; content: string }> }) {
    if (typeof body.message !== 'string' || !body.message.trim() || body.message.length > 8000) {
      throw new BadRequestException('message must contain 1 to 8000 characters');
    }
    const history = Array.isArray(body.history) ? body.history.slice(-12).filter(
      (item) => item && (item.role === 'user' || item.role === 'assistant') &&
        typeof item.content === 'string' && item.content.length <= 8000,
    ) : [];
    return this.assistant.reply(req.user.id, body.message.trim(), history);
  }
}
