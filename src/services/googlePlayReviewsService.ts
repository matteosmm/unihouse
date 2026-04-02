import { supabase } from '../config/supabase';

export interface PlayReview {
  reviewId: string;
  authorName: string;
  starRating: number;
  comment: string;
  appVersionCode?: string | null;
  device?: string | null;
  language?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  developerReply?: {
    text: string;
    updatedAt?: string | null;
  } | null;
}

interface PlayReviewsResponse {
  reviews: PlayReview[];
  nextPageToken: string | null;
}

const FUNCTION_NAME = 'google-play-reviews';

export const fetchGooglePlayReviews = async (
  pageToken?: string | null,
  maxResults: number = 20
): Promise<PlayReviewsResponse> => {
  const { data, error } = await supabase.functions.invoke(FUNCTION_NAME, {
    body: {
      action: 'listReviews',
      pageToken: pageToken || undefined,
      maxResults,
    },
  });

  if (error) {
    throw new Error(error.message || 'Failed to fetch Google Play reviews');
  }

  if (!data?.success) {
    throw new Error(data?.error || 'Failed to fetch Google Play reviews');
  }

  return {
    reviews: data.reviews || [],
    nextPageToken: data.nextPageToken || null,
  };
};

export const replyToGooglePlayReview = async (
  reviewId: string,
  replyText: string
): Promise<void> => {
  const { data, error } = await supabase.functions.invoke(FUNCTION_NAME, {
    body: {
      action: 'replyToReview',
      reviewId,
      replyText,
    },
  });

  if (error) {
    throw new Error(error.message || 'Failed to send review reply');
  }

  if (!data?.success) {
    throw new Error(data?.error || 'Failed to send review reply');
  }
};
