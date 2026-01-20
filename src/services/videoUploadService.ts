import { supabase } from '../config/supabase';
import * as FileSystem from 'expo-file-system';

interface VideoUploadResult {
  publicUrl: string;
  bucketName: string;
  filePath: string;
  fileSize: number;
}

/**
 * Get the next available video bucket from the pool of 100 buckets
 */
const getNextAvailableBucket = async (): Promise<string> => {
  try {
    const { data, error } = await supabase.rpc('get_next_available_video_bucket');
    
    if (error) {
      console.error('Error getting next bucket:', error);
      // Fallback to first bucket if function fails
      return 'ad-videos-001';
    }
    
    return data || 'ad-videos-001';
  } catch (error) {
    console.error('Error calling bucket function:', error);
    return 'ad-videos-001';
  }
};

/**
 * Update bucket usage statistics after upload
 */
const updateBucketUsage = async (bucketName: string, fileSize: number): Promise<void> => {
  try {
    await supabase.rpc('update_bucket_usage', {
      p_bucket_name: bucketName,
      p_file_size: fileSize,
    });
  } catch (error) {
    console.error('Error updating bucket usage:', error);
    // Non-critical error, don't throw
  }
};

/**
 * Get file extension from URI
 */
const getFileExtension = (uri: string): string => {
  const match = uri.match(/\.([^./?]+)(\?|$)/);
  return match ? match[1].toLowerCase() : 'mp4';
};

/**
 * Get content type for video file
 */
const getVideoContentType = (extension: string): string => {
  const contentTypes: Record<string, string> = {
    mp4: 'video/mp4',
    mov: 'video/quicktime',
    avi: 'video/x-msvideo',
    mkv: 'video/x-matroska',
    webm: 'video/webm',
  };
  return contentTypes[extension] || 'video/mp4';
};

/**
 * Validate video duration (max 7 minutes = 420 seconds)
 */
export const validateVideoDuration = (durationSeconds: number): boolean => {
  const MAX_DURATION = 420; // 7 minutes
  return durationSeconds <= MAX_DURATION;
};

/**
 * Upload advertisement video to one of 100 buckets with automatic load balancing
 * @param uri - Local video file URI
 * @param userId - User ID for organizing files
 * @param durationSeconds - Video duration in seconds (optional)
 * @returns Upload result with public URL and metadata
 */
export const uploadAdvertisementVideo = async (
  uri: string,
  userId: string,
  durationSeconds?: number
): Promise<VideoUploadResult> => {
  try {
    // Validate duration if provided
    if (durationSeconds && !validateVideoDuration(durationSeconds)) {
      throw new Error('Video duration exceeds 7 minutes. Please select a shorter video.');
    }

    // Get file info
    const fileInfo = await FileSystem.getInfoAsync(uri);
    if (!fileInfo.exists) {
      throw new Error('Video file not found');
    }

    const fileSize = fileInfo.size || 0;
    
    // Check file size (max 500MB)
    const MAX_SIZE = 500 * 1024 * 1024; // 500MB
    if (fileSize > MAX_SIZE) {
      throw new Error('Video file is too large. Maximum size is 500MB (approximately 7 minutes of video).');
    }

    // Get next available bucket
    const bucketName = await getNextAvailableBucket();
    console.log('Selected bucket:', bucketName);

    // Generate unique file path
    const fileExt = getFileExtension(uri);
    const timestamp = Date.now();
    const randomStr = Math.random().toString(36).substring(7);
    const filePath = `${userId}/videos/${timestamp}-${randomStr}.${fileExt}`;

    // Read file as blob
    const response = await fetch(uri);
    if (!response.ok) {
      throw new Error(`Failed to read video file (status ${response.status})`);
    }

    const blob = await response.blob();
    const contentType = getVideoContentType(fileExt);

    console.log('Uploading video:', {
      bucket: bucketName,
      path: filePath,
      size: `${(fileSize / 1024 / 1024).toFixed(2)}MB`,
      contentType,
    });

    // Upload to selected bucket
    const { data, error } = await supabase.storage
      .from(bucketName)
      .upload(filePath, blob, {
        contentType,
        upsert: false,
        cacheControl: '3600',
      });

    if (error) {
      console.error('Video upload error:', error);
      throw new Error(error.message || 'Failed to upload video');
    }

    // Get public URL
    const { data: publicUrlData } = supabase.storage
      .from(bucketName)
      .getPublicUrl(filePath);

    const publicUrl = publicUrlData.publicUrl;

    // Update bucket usage statistics
    await updateBucketUsage(bucketName, fileSize);

    // Store video metadata
    const { error: metadataError } = await supabase
      .from('ad_video_metadata')
      .insert({
        user_id: userId,
        bucket_name: bucketName,
        file_path: filePath,
        file_size: fileSize,
        duration_seconds: durationSeconds || null,
        public_url: publicUrl,
        status: 'active',
      });

    if (metadataError) {
      console.error('Error storing video metadata:', metadataError);
      // Non-critical error, don't throw
    }

    console.log('Video uploaded successfully:', publicUrl);

    return {
      publicUrl,
      bucketName,
      filePath,
      fileSize,
    };
  } catch (error: any) {
    console.error('Error uploading advertisement video:', error);

    // Provide user-friendly error messages
    if (error.message?.includes('OOM') || error.message?.includes('memory')) {
      throw new Error('Video file is too large. Please select a shorter video or compress it.');
    }

    throw error;
  }
};

/**
 * Delete advertisement video from storage
 */
export const deleteAdvertisementVideo = async (
  bucketName: string,
  filePath: string
): Promise<boolean> => {
  try {
    const { error } = await supabase.storage
      .from(bucketName)
      .remove([filePath]);

    if (error) {
      console.error('Error deleting video:', error);
      return false;
    }

    // Update metadata status
    await supabase
      .from('ad_video_metadata')
      .update({ status: 'deleted', updated_at: new Date().toISOString() })
      .eq('bucket_name', bucketName)
      .eq('file_path', filePath);

    return true;
  } catch (error) {
    console.error('Error in deleteAdvertisementVideo:', error);
    return false;
  }
};

/**
 * Get bucket statistics
 */
export const getBucketStatistics = async () => {
  try {
    const { data, error } = await supabase.rpc('get_bucket_statistics');
    
    if (error) {
      console.error('Error getting bucket statistics:', error);
      return [];
    }
    
    return data || [];
  } catch (error) {
    console.error('Error in getBucketStatistics:', error);
    return [];
  }
};
