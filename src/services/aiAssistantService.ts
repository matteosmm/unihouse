import { supabase } from '../config/supabase';
import { assistantHelp } from '../../supabase/functions/_shared/assistantHelp';

export type AssistantRole = 'user' | 'assistant';

export interface AssistantHistoryItem {
  role: AssistantRole;
  text: string;
}

interface AssistantResponse {
  answer?: string;
  error?: string;
  model?: string;
}

const SESSION_TIMEOUT_MS = 8_000;
const REQUEST_TIMEOUT_MS = 30_000;

const withTimeout = <T>(
  operation: Promise<T>,
  timeoutMs: number,
  message: string,
  onTimeout?: () => void
): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const timeout = setTimeout(() => {
      onTimeout?.();
      reject(new Error(message));
    }, timeoutMs);

    operation.then(
      (value) => {
        clearTimeout(timeout);
        resolve(value);
      },
      (error) => {
        clearTimeout(timeout);
        reject(error);
      }
    );
  });

const getFunctionErrorMessage = async (error: any): Promise<string> => {
  try {
    const details = await error?.context?.json?.();
    if (typeof details?.error === 'string' && details.error.trim()) {
      return details.error.trim();
    }
  } catch {
    // The generic message below is safer than exposing an unreadable response.
  }

  return 'The UniHouse Assistant could not respond. Please check your connection and try again.';
};

export const askUniHouseAssistant = async (
  message: string,
  history: AssistantHistoryItem[] = [],
  role = 'student'
): Promise<string> => {
  const cleanMessage = message.trim().slice(0, 800);
  if (!cleanMessage) throw new Error('Please enter a question.');

  // Session reads can wait behind an auth refresh lock on a poor connection.
  // Time-bound this step as well as the function call so the composer always
  // leaves its "Thinking" state.
  const { data: sessionData } = await withTimeout(
    supabase.auth.getSession(),
    SESSION_TIMEOUT_MS,
    'Your session could not be checked. Please check your connection and try again.'
  );
  if (!sessionData.session) {
    throw new Error('Please sign in again to use the UniHouse Assistant.');
  }

  const controller = new AbortController();

  try {
    const invocation = supabase.functions.invoke<AssistantResponse>('unihouse-assistant', {
      body: {
        message: cleanMessage,
        history: history.slice(-6).map((item) => ({
          role: item.role,
          text: item.text.slice(0, 1200),
        })),
      },
      signal: controller.signal,
    });

    const { data, error } = await withTimeout(
      invocation,
      REQUEST_TIMEOUT_MS,
      'The assistant is taking too long. Please try again.',
      () => controller.abort()
    );
    if (error) {
      if (error.context?.status === 401) throw new Error('Please sign in again to use the assistant.');
      return 'The AI service is temporarily unavailable. Here is the UniHouse help guide:\n\n' + assistantHelp(cleanMessage, role);
    }
    if (!data?.answer?.trim()) {
      throw new Error(data?.error || 'The assistant did not return an answer. Please try again.');
    }

    return data.answer.trim();
  } catch (error: any) {
    if (error?.message?.includes('sign in again')) throw error;
    return 'The AI service could not respond. Here is the UniHouse help guide:\n\n' + assistantHelp(cleanMessage, role);
  } finally {
    controller.abort();
  }
};
