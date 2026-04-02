import AsyncStorage from '@react-native-async-storage/async-storage';
import { Linking, Platform } from 'react-native';
import * as StoreReview from 'expo-store-review';

interface ReviewPromptState {
  lastPromptAt?: string;
  lastMilestonePrompted?: number;
}

interface BookingReviewPromptInput {
  userId: string;
  successfulBookings: number;
}

const REVIEW_STATE_PREFIX = 'in_app_review_state_v1';
const BOOKINGS_THRESHOLD = 3;
const REVIEW_COOLDOWN_DAYS = 90;
const ANDROID_PACKAGE_NAME = 'com.unihome.unihouse';

const getStateKey = (userId: string) => `${REVIEW_STATE_PREFIX}:${userId}`;

const readPromptState = async (userId: string): Promise<ReviewPromptState> => {
  try {
    const raw = await AsyncStorage.getItem(getStateKey(userId));
    if (!raw) return {};

    const parsed = JSON.parse(raw) as ReviewPromptState;
    return parsed ?? {};
  } catch {
    return {};
  }
};

const writePromptState = async (userId: string, state: ReviewPromptState) => {
  await AsyncStorage.setItem(getStateKey(userId), JSON.stringify(state));
};

const hasCooldownElapsed = (lastPromptAt?: string) => {
  if (!lastPromptAt) return true;

  const elapsedMs = Date.now() - new Date(lastPromptAt).getTime();
  const cooldownMs = REVIEW_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;
  return elapsedMs >= cooldownMs;
};

const openPlayStoreListing = async () => {
  const nativeIntentUrl = `market://details?id=${ANDROID_PACKAGE_NAME}`;
  const webUrl = `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE_NAME}`;

  const canUseIntent = await Linking.canOpenURL(nativeIntentUrl);
  if (canUseIntent) {
    await Linking.openURL(nativeIntentUrl);
    return;
  }

  await Linking.openURL(webUrl);
};

export const maybePromptForBookingMilestone = async ({
  userId,
  successfulBookings,
}: BookingReviewPromptInput): Promise<boolean> => {
  if (Platform.OS !== 'android') return false;
  if (!userId || successfulBookings < BOOKINGS_THRESHOLD) return false;

  const currentMilestone = Math.floor(successfulBookings / BOOKINGS_THRESHOLD);
  if (currentMilestone <= 0) return false;

  const currentState = await readPromptState(userId);

  if (!hasCooldownElapsed(currentState.lastPromptAt)) return false;

  const lastMilestone = currentState.lastMilestonePrompted || 0;
  if (currentMilestone <= lastMilestone) return false;

  try {
    const canPromptInApp = await StoreReview.isAvailableAsync();

    if (canPromptInApp) {
      await StoreReview.requestReview();
    } else {
      await openPlayStoreListing();
    }

    await writePromptState(userId, {
      lastPromptAt: new Date().toISOString(),
      lastMilestonePrompted: currentMilestone,
    });

    return true;
  } catch (error) {
    console.warn('In-app review prompt failed:', error);
    return false;
  }
};
