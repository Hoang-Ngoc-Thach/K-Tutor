import { BadGatewayException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';

@Injectable()
export class GeminiService {
  private readonly logger = new Logger(GeminiService.name);
  async generateJson(prompt: string): Promise<Record<string, unknown>> {
    return this.generateJsonWithParts([{ text: prompt }]);
  }

  async generateJsonWithParts(
    parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }>,
  ): Promise<Record<string, unknown>> {
    return this.generateJsonWithContents([{ role: 'user', parts }]);
  }

  async generateJsonWithContents(
    contents: Array<{ role: 'user' | 'model'; parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> }>,
  ): Promise<Record<string, unknown>> {
    const apiKey = process.env.GEMINI_API_KEY;
    const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
    if (!apiKey) throw new ServiceUnavailableException('AI_NOT_CONFIGURED');

    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify({
            contents,
            generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 8192 },
          }),
        },
      );
      if (!response.ok) {
        const body = (await response.text()).slice(0, 1000);
        this.logger.error(`Gemini HTTP ${response.status}: ${body}`);
        throw new Error(`Gemini HTTP ${response.status}`);
      }
      let payload: any;
      try {
        payload = await response.json();
      } catch (error) {
        this.logger.error(`Gemini response JSON parse failed: ${error instanceof Error ? error.message : String(error)}`);
        throw error;
      }
      const output = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (typeof output !== 'string') throw new Error('Gemini response was empty');
      const parsed = JSON.parse(output);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Gemini response was not a JSON object');
      }
      return parsed;
    } catch (error) {
      if (!(error instanceof Error && error.message.startsWith('Gemini HTTP '))) {
        this.logger.error(`Gemini request failed: ${error instanceof Error ? error.message : String(error)}`);
      }
      throw new BadGatewayException('AI_SERVICE_FAILED');
    }
  }
}
