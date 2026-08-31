import { supabase } from '../config/supabase';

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

const REQUEST_TIMEOUT_MS = 25_000;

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
  history: AssistantHistoryItem[] = []
): Promise<string> => {
  const cleanMessage = message.trim().slice(0, 800);
  if (!cleanMessage) throw new Error('Please enter a question.');

  const { data: sessionData } = await supabase.auth.getSession();
  if (!sessionData.session) {
    throw new Error('Please sign in again to use the UniHouse Assistant.');
  }

  let timeout: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeout = setTimeout(
      () => reject(new Error('The assistant is taking too long. Please try again.')),
      REQUEST_TIMEOUT_MS
    );
  });

  try {
    const invocation = supabase.functions.invoke<AssistantResponse>('unihouse-assistant', {
      body: {
        message: cleanMessage,
        history: history.slice(-6).map((item) => ({
          role: item.role,
          text: item.text.slice(0, 1200),
        })),
      },
    });

    const { data, error } = await Promise.race([invocation, timeoutPromise]);
    if (error) throw new Error(await getFunctionErrorMessage(error));
    if (!data?.answer?.trim()) {
      throw new Error(data?.error || 'The assistant did not return an answer. Please try again.');
    }

    return data.answer.trim();
  } finally {
    if (timeout) clearTimeout(timeout);
  }
};
