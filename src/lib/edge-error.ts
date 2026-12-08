const GENERIC_EDGE_ERROR_MESSAGES = [
  'edge function returned a non-2xx status code',
  'relay error invoking the edge function',
  'failed to send a request to the edge function',
];

function isGenericEdgeErrorMessage(message: string): boolean {
  const normalized = message.trim().toLowerCase();
  if (!normalized) return true;
  return GENERIC_EDGE_ERROR_MESSAGES.some((generic) => normalized.includes(generic));
}

function mapStatusToThaiMessage(status: number): string | null {
  if (status === 401) {
    return 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่อีกครั้ง';
  }
  if (status === 403) {
    return 'คุณไม่มีสิทธิ์ดำเนินการนี้';
  }
  if (status === 404) {
    return 'ไม่พบข้อมูลหรือบริการที่ร้องขอ';
  }
  if (status === 429) {
    return 'ทำรายการถี่เกินไป กรุณารอสักครู่แล้วลองใหม่';
  }
  if (status >= 500) {
    return 'เซิร์ฟเวอร์ขัดข้องชั่วคราว กรุณาลองใหม่อีกครั้ง';
  }
  return null;
}

function isResponseLike(value: unknown): value is Response {
  return (
    typeof value === 'object' &&
    value !== null &&
    'status' in value &&
    typeof (value as Response).status === 'number' &&
    ('json' in value || 'text' in value)
  );
}

function extractBodyMessage(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null;
  const record = body as Record<string, unknown>;
  for (const key of ['error', 'message', 'details'] as const) {
    const candidate = record[key];
    if (typeof candidate === 'string') {
      const trimmed = candidate.trim();
      if (trimmed && !isGenericEdgeErrorMessage(trimmed)) {
        return trimmed;
      }
    }
  }
  return null;
}

async function extractMessageFromResponse(response: Response): Promise<string | null> {
  // Try JSON first on a clone so we can fall back to text if JSON parsing fails
  try {
    const jsonSource = typeof response.clone === 'function' ? response.clone() : response;
    if (typeof jsonSource.json === 'function') {
      const parsed = await jsonSource.json();
      const extracted = extractBodyMessage(parsed);
      if (extracted) return extracted;
    }
  } catch {
    // Ignore JSON parse failures and try plain text
  }

  try {
    const textSource = typeof response.clone === 'function' ? response.clone() : response;
    if (typeof textSource.text === 'function') {
      const rawText = (await textSource.text()).trim();
      if (rawText && !rawText.startsWith('<') && !isGenericEdgeErrorMessage(rawText)) {
        try {
          const parsed = JSON.parse(rawText);
          const extracted = extractBodyMessage(parsed);
          if (extracted) return extracted;
        } catch {
          // Plain text response (avoid huge raw payloads)
          if (rawText.length <= 300) {
            return rawText;
          }
        }
      }
    }
  } catch {
    // Ignore text read failures
  }

  return mapStatusToThaiMessage(response.status);
}

export async function getEdgeFunctionErrorMessage(
  error: unknown,
  fallback = 'เกิดข้อผิดพลาดในการเชื่อมต่อระบบ กรุณาลองใหม่อีกครั้ง',
): Promise<string> {
  if (!error) return fallback;

  if (typeof error === 'string') {
    const trimmed = error.trim();
    return trimmed && !isGenericEdgeErrorMessage(trimmed) ? trimmed : fallback;
  }

  if (typeof error === 'object') {
    const errObj = error as {
      name?: unknown;
      message?: unknown;
      context?: unknown;
    };

    if (isResponseLike(errObj.context)) {
      const responseMessage = await extractMessageFromResponse(errObj.context);
      if (responseMessage) return responseMessage;
    }

    if (errObj.name === 'FunctionsFetchError' || errObj.name === 'FunctionsRelayError') {
      return fallback;
    }

    if (typeof errObj.message === 'string') {
      const trimmed = errObj.message.trim();
      if (trimmed && !isGenericEdgeErrorMessage(trimmed)) {
        return trimmed;
      }
    }
  }

  return fallback;
}
