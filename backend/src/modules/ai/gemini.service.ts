import { BadGatewayException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';

const GEMINI_MAX_ATTEMPTS = 2;
const GEMINI_RETRYABLE_STATUSES = new Set([429, 500, 502, 503, 504]);
const GEMINI_RETRY_DELAYS_MS = [400, 1200];

function wait(milliseconds: number) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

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
      let response: Response | undefined;
      for (let attempt = 0; attempt < GEMINI_MAX_ATTEMPTS; attempt += 1) {
        try {
          response = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
            {
              method: 'POST',
              signal: AbortSignal.timeout(25000),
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
        } catch (error) {
          if (attempt === GEMINI_MAX_ATTEMPTS - 1) throw error;
          this.logger.warn(`Gemini request failed; retrying (${attempt + 1}/${GEMINI_MAX_ATTEMPTS - 1})`);
          await wait(GEMINI_RETRY_DELAYS_MS[attempt]);
          continue;
        }

        if (response.ok) break;
        const body = (await response.text()).slice(0, 1000);
        if (!GEMINI_RETRYABLE_STATUSES.has(response.status) || attempt === GEMINI_MAX_ATTEMPTS - 1) {
          this.logger.error(`Gemini HTTP ${response.status}: ${body}`);
          throw new Error(`Gemini HTTP ${response.status}`);
        }
        this.logger.warn(`Gemini HTTP ${response.status}; retrying (${attempt + 1}/${GEMINI_MAX_ATTEMPTS - 1}): ${body}`);
        await wait(GEMINI_RETRY_DELAYS_MS[attempt]);
      }

      if (!response?.ok) throw new Error('Gemini request did not complete');
      let payload: any;
      try {
        payload = await response.json();
      } catch (error) {
        this.logger.error(`Gemini response JSON parse failed: ${error instanceof Error ? error.message : String(error)}`);
        throw error;
      }
      const output = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (typeof output !== 'string') throw new Error('Gemini response was empty');
      const jsonOutput = output.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
      const parsed = JSON.parse(jsonOutput);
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
