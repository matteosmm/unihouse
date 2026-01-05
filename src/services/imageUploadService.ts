import { supabase } from '../config/supabase';
import * as FileSystem from 'expo-file-system';

const getFileExtension = (uri: string): string => {
  try {
    const lastSegment = uri.split('/').pop() ?? '';
    const match = /\.([a-zA-Z0-9]+)(?:\?|#|$)/.exec(lastSegment);
    if (match?.[1]) {
      return match[1].toLowerCase();
    }
  } catch (error) {
    console.warn('Failed to parse file extension from uri:', uri, error);
  }
  return 'jpg';
};

/**
 * Detect if file is a video based on extension
 */
const isVideoFile = (fileExt: string): boolean => {
  const videoExtensions = ['mp4', 'mov', 'avi', 'webm', 'mpeg', 'mpg', 'mkv', 'm4v'];
  return videoExtensions.includes(fileExt.toLowerCase());
};

/**
 * Get content type for file
 */
const getContentType = (fileExt: string, responseContentType?: string | null): string => {
  if (responseContentType) {
    return responseContentType;
  }
  
  // Video types
  if (isVideoFile(fileExt)) {
    const videoTypes: { [key: string]: string } = {
      'mp4': 'video/mp4',
      'mov': 'video/quicktime',
      'avi': 'video/x-msvideo',
      'webm': 'video/webm',
      'mpeg': 'video/mpeg',
      'mpg': 'video/mpeg',
      'mkv': 'video/x-matroska',
      'm4v': 'video/x-m4v',
    };
    return videoTypes[fileExt] || 'video/mp4';
  }
  
  // Audio types
  if (['m4a', 'caf', 'mp3', 'wav'].includes(fileExt)) {
    return `audio/${fileExt}`;
  }
  
  // Image types
  return `image/${fileExt}`;
};

const ensureLocalFileUri = async (uri: string, fileNameWithExt: string): Promise<string> => {
  if (uri.startsWith('file://')) {
    return uri;
  }

  const { cacheDirectory, documentDirectory } = FileSystem as unknown as {
    cacheDirectory?: string | null;
    documentDirectory?: string | null;
  };

  const baseDir = cacheDirectory ?? documentDirectory ?? null;

  if (!baseDir) {
    return uri;
  }

  const destination = `${baseDir}${fileNameWithExt}`;

  try {
    await FileSystem.copyAsync({ from: uri, to: destination });
    return destination;
  } catch (error) {
    console.warn('Failed to copy file from content URI, using original uri as fallback:', error);
    return uri;
  }
};

/**
 * Upload an image to Supabase Storage
 * @param uri - Local file URI from image picker
 * @param bucket - Storage bucket name (default: 'listings')
 * @returns Public URL of uploaded image
 */
export const uploadImage = async (
  uri: string,
  bucket: string = 'listings'
): Promise<string> => {
  try {
    console.log('Uploading image:', uri);

    // Generate unique filename
    const fileExt = getFileExtension(uri);
    const fileName = `${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;
    const filePath = `${fileName}`;

    // Ensure we have a local file:// URI before reading
    const localUri = await ensureLocalFileUri(uri, fileName);

    const response = await fetch(localUri);
    if (!response.ok) {
      throw new Error(`Failed to read file for upload (status ${response.status})`);
    }

    const arrayBuffer = await response.arrayBuffer();
    console.log('Upload arrayBuffer byteLength:', arrayBuffer.byteLength);

    // Determine content type
    const responseContentType = response.headers.get('Content-Type');
    const contentType = getContentType(fileExt, responseContentType);
    console.log('Content type:', contentType);

    // Upload to Supabase Storage using ArrayBuffer
    const { data, error } = await supabase.storage
      .from(bucket)
      .upload(filePath, arrayBuffer, {
        contentType,
        upsert: false,
        cacheControl: '3600',
      });

    if (error) {
      console.error('Upload error:', error);
      throw error;
    }

    console.log('Upload successful:', data);

    // Get public URL
    const { data: publicUrlData } = supabase.storage
      .from(bucket)
      .getPublicUrl(filePath);

    console.log('Public URL:', publicUrlData.publicUrl);
    return publicUrlData.publicUrl;
  } catch (error) {
    console.error('Error uploading image:', error);
    throw error;
  }
};

/**
 * Upload multiple images
 * @param uris - Array of local file URIs
 * @param bucket - Storage bucket name
 * @returns Array of public URLs
 */
export const uploadMultipleImages = async (
  uris: string[],
  bucket: string = 'listings'
): Promise<string[]> => {
  try {
    const uploadPromises = uris.map(uri => uploadImage(uri, bucket));
    const urls = await Promise.all(uploadPromises);
    return urls;
  } catch (error) {
    console.error('Error uploading multiple images:', error);
    throw error;
  }
};

/**
 * Delete an image from Supabase Storage
 * @param url - Public URL of the image
 * @param bucket - Storage bucket name
 */
export const deleteImage = async (
  url: string,
  bucket: string = 'listings'
): Promise<void> => {
  try {
    // Extract file path from URL
    const urlParts = url.split('/');
    const filePath = urlParts[urlParts.length - 1];

    const { error } = await supabase.storage
      .from(bucket)
      .remove([filePath]);

    if (error) {
      console.error('Delete error:', error);
      throw error;
    }
  } catch (error) {
    console.error('Error deleting image:', error);
    throw error;
  }
};

/**
 * Upload advertisement media (image or video) to advertisements bucket
 * @param uri - Local file URI
 * @param userId - User ID for organizing files
 * @returns Public URL of uploaded media
 */
export const uploadAdvertisementMedia = async (
  uri: string,
  userId: string
): Promise<string> => {
  try {
    const fileExt = getFileExtension(uri);
    const mediaType = isVideoFile(fileExt) ? 'videos' : 'images';
    const fileName = `${userId}/${mediaType}/${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;
    
    console.log('Starting upload for:', fileName);
    
    // For videos, use base64 encoding to reduce memory footprint
    let uploadData: any;
    let contentType: string;
    
    if (isVideoFile(fileExt)) {
      // For videos, use fetch with smaller buffer to reduce memory usage
      const localUri = await ensureLocalFileUri(uri, `ad-video-${Date.now()}.${fileExt}`);
      const response = await fetch(localUri);
      
      if (!response.ok) {
        throw new Error(`Failed to read video file (status ${response.status})`);
      }
      
      // Use arrayBuffer for videos too, but we've already validated size
      uploadData = await response.arrayBuffer();
      contentType = getContentType(fileExt, response.headers.get('Content-Type'));
    } else {
      // For images, use standard fetch method
      const localUri = await ensureLocalFileUri(uri, `ad-${Date.now()}.${fileExt}`);
      const response = await fetch(localUri);
      
      if (!response.ok) {
        throw new Error(`Failed to read file for upload (status ${response.status})`);
      }
      
      uploadData = await response.arrayBuffer();
      const responseContentType = response.headers.get('Content-Type');
      contentType = getContentType(fileExt, responseContentType);
    }
    
    const { data, error } = await supabase.storage
      .from('advertisements')
      .upload(fileName, uploadData, {
        contentType,
        upsert: false,
        cacheControl: '3600',
      });
    
    if (error) {
      console.error('Advertisement media upload error:', error);
      throw new Error(error.message || 'Failed to upload media');
    }
    
    const { data: publicUrlData } = supabase.storage
      .from('advertisements')
      .getPublicUrl(fileName);
    
    console.log('Advertisement media uploaded successfully:', publicUrlData.publicUrl);
    return publicUrlData.publicUrl;
  } catch (error: any) {
    console.error('Error uploading advertisement media:', error);
    
    // Provide user-friendly error messages
    if (error.message?.includes('OOM') || error.message?.includes('memory')) {
      throw new Error('File is too large. Please select a smaller video (under 20MB) or compress it.');
    }
    
    throw error;
  }
};

/**
 * Upload multiple advertisement media files
 * @param uris - Array of file URIs
 * @param userId - User ID
 * @returns Array of public URLs
 */
export const uploadAdvertisementMediaMultiple = async (
  uris: string[],
  userId: string
): Promise<string[]> => {
  try {
    const uploadPromises = uris.map(uri => uploadAdvertisementMedia(uri, userId));
    const urls = await Promise.all(uploadPromises);
    return urls;
  } catch (error) {
    console.error('Error uploading multiple advertisement media:', error);
    throw error;
  }
};

/**
 * Delete advertisement media
 * @param url - Public URL
 */
export const deleteAdvertisementMedia = async (url: string): Promise<void> => {
  try {
    // Extract file path from URL
    const urlParts = url.split('/advertisements/');
    if (urlParts.length < 2) {
      throw new Error('Invalid advertisement media URL');
    }
    const filePath = urlParts[1];
    
    const { error } = await supabase.storage
      .from('advertisements')
      .remove([filePath]);
    
    if (error) {
      console.error('Delete error:', error);
      throw error;
    }
    
    console.log('Advertisement media deleted:', filePath);
  } catch (error) {
    console.error('Error deleting advertisement media:', error);
    throw error;
  }
};
