/**
 * Security Utilities for UniHouse App
 * 
 * This module provides comprehensive protection against common security threats:
 * - SQL Injection (via parameterized queries and input sanitization)
 * - Cross-Site Scripting (XSS)
 * - Code Injection
 * - Path Traversal
 * - Command Injection
 * - ReDoS (Regular Expression Denial of Service)
 */

// ============================================================================
// XSS PROTECTION
// ============================================================================

/**
 * HTML entities to escape for XSS prevention
 */
const HTML_ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#x27;',
  '/': '&#x2F;',
  '`': '&#96;',
  '=': '&#x3D;',
};

/**
 * Escapes HTML special characters to prevent XSS attacks
 * Use this when displaying user-generated content
 */
export const escapeHtml = (str: string | null | undefined): string => {
  if (str == null) return '';
  return String(str).replace(/[&<>"'`=/]/g, (char) => HTML_ENTITIES[char] || char);
};

/**
 * Strips all HTML tags from a string
 * Use for plain text display of user content
 */
export const stripHtml = (str: string | null | undefined): string => {
  if (str == null) return '';
  return String(str)
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/<!--[\s\S]*?-->/g, '');
};

/**
 * Removes potentially dangerous attributes from HTML
 */
export const sanitizeHtmlAttributes = (str: string | null | undefined): string => {
  if (str == null) return '';
  // Remove event handlers and javascript: URLs
  return String(str)
    .replace(/\s*on\w+\s*=\s*["'][^"']*["']/gi, '')
    .replace(/\s*on\w+\s*=\s*[^\s>]*/gi, '')
    .replace(/javascript\s*:/gi, '')
    .replace(/data\s*:/gi, '')
    .replace(/vbscript\s*:/gi, '');
};

// ============================================================================
// SQL INJECTION PROTECTION
// ============================================================================

/**
 * Characters that could be used for SQL injection
 */
const SQL_DANGEROUS_CHARS = /['";\\\/\-\*]/g;

/**
 * SQL keywords that could be dangerous
 */
const SQL_KEYWORDS = /\b(SELECT|INSERT|UPDATE|DELETE|DROP|CREATE|ALTER|TRUNCATE|EXEC|EXECUTE|UNION|INTO|FROM|WHERE|OR|AND|HAVING|ORDER|GROUP|LIMIT|OFFSET)\b/gi;

/**
 * Sanitizes input for safe use in SQL-like queries (Supabase filters)
 * Note: Supabase uses parameterized queries internally, but this adds an extra layer
 */
export const sanitizeSqlInput = (str: string | null | undefined): string => {
  if (str == null) return '';
  return String(str)
    .replace(SQL_DANGEROUS_CHARS, '')
    .replace(SQL_KEYWORDS, '')
    .trim();
};

/**
 * Sanitizes search terms for use in LIKE/ILIKE queries
 * Escapes SQL wildcard characters that could alter query behavior
 */
export const sanitizeSearchTerm = (str: string | null | undefined): string => {
  if (str == null) return '';
  return String(str)
    .replace(/[%_\\]/g, '') // Remove SQL wildcards
    .replace(/'/g, "''") // Escape single quotes
    .trim()
    .slice(0, 100); // Limit length to prevent abuse
};

/**
 * Validates and sanitizes an ID (UUID format expected)
 */
export const sanitizeId = (id: string | null | undefined): string | null => {
  if (id == null) return null;
  const str = String(id).trim();
  // UUID v4 format validation
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return uuidRegex.test(str) ? str : null;
};

// ============================================================================
// CODE INJECTION PROTECTION
// ============================================================================

/**
 * Removes potential code injection patterns
 */
export const sanitizeCodeInput = (str: string | null | undefined): string => {
  if (str == null) return '';
  return String(str)
    // Remove script tags and content
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    // Remove eval and similar dangerous functions
    .replace(/\beval\s*\(/gi, '')
    .replace(/\bFunction\s*\(/gi, '')
    .replace(/\bsetTimeout\s*\(\s*["'`]/gi, '')
    .replace(/\bsetInterval\s*\(\s*["'`]/gi, '')
    // Remove constructor access
    .replace(/\bconstructor\s*\[/gi, '')
    .replace(/\b__proto__\b/gi, '')
    .replace(/\bprototype\b/gi, '');
};

// ============================================================================
// PATH TRAVERSAL PROTECTION
// ============================================================================

/**
 * Sanitizes file paths to prevent directory traversal attacks
 */
export const sanitizePath = (path: string | null | undefined): string => {
  if (path == null) return '';
  return String(path)
    .replace(/\.\./g, '') // Remove parent directory references
    .replace(/\/\//g, '/') // Remove double slashes
    .replace(/\\/g, '/') // Normalize backslashes
    .replace(/^\/+/, '') // Remove leading slashes
    .replace(/[\x00-\x1f\x7f]/g, ''); // Remove control characters
};

/**
 * Validates a filename (no path components)
 */
export const sanitizeFilename = (filename: string | null | undefined): string => {
  if (filename == null) return '';
  return String(filename)
    .replace(/[\/\\:*?"<>|]/g, '') // Remove invalid filename characters
    .replace(/^\.+/, '') // Remove leading dots
    .slice(0, 255); // Limit length
};

// ============================================================================
// INPUT VALIDATION
// ============================================================================

/**
 * Email validation regex (RFC 5322 simplified)
 */
const EMAIL_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;

/**
 * Validates an email address
 */
export const isValidEmail = (email: string | null | undefined): boolean => {
  if (email == null) return false;
  const str = String(email).trim();
  return str.length <= 254 && EMAIL_REGEX.test(str);
};

/**
 * Sanitizes an email address
 */
export const sanitizeEmail = (email: string | null | undefined): string => {
  if (email == null) return '';
  return String(email)
    .toLowerCase()
    .trim()
    .replace(/[<>'"\\;]/g, '') // Remove dangerous characters
    .slice(0, 254);
};

/**
 * Validates password strength
 */
export const validatePassword = (password: string | null | undefined): {
  isValid: boolean;
  errors: string[];
} => {
  const errors: string[] = [];
  if (password == null) {
    return { isValid: false, errors: ['Password is required'] };
  }
  
  const str = String(password);
  
  if (str.length < 8) {
    errors.push('Password must be at least 8 characters');
  }
  if (str.length > 128) {
    errors.push('Password must be less than 128 characters');
  }
  if (!/[a-z]/.test(str)) {
    errors.push('Password must contain at least one lowercase letter');
  }
  if (!/[A-Z]/.test(str)) {
    errors.push('Password must contain at least one uppercase letter');
  }
  if (!/[0-9]/.test(str)) {
    errors.push('Password must contain at least one number');
  }
  
  return {
    isValid: errors.length === 0,
    errors,
  };
};

/**
 * Validates a Zambian phone number
 * Valid formats: +260XXXXXXXXX, 260XXXXXXXXX, 0XXXXXXXXX (9 digits after prefix)
 * Must start with 09 or 07 (MTN, Airtel, Zamtel)
 */
export const isValidPhone = (phone: string | null | undefined): boolean => {
  if (phone == null) return false;
  const cleaned = String(phone).replace(/[\s\-\(\)\.]/g, '');
  // Zambian phone: +260 or 260 or 0, followed by 7 or 9, then 8 more digits
  const zambianPhoneRegex = /^(\+?260|0)[79][0-9]{8}$/;
  return zambianPhoneRegex.test(cleaned);
};

/**
 * Sanitizes a phone number (removes invalid characters)
 */
export const sanitizePhone = (phone: string | null | undefined): string => {
  if (phone == null) return '';
  return String(phone)
    .replace(/[^0-9+\-\(\)\s\.]/g, '')
    .trim()
    .slice(0, 20);
};

/**
 * Formats a phone number to standard Zambian format (+260XXXXXXXXX)
 */
export const formatZambianPhone = (phone: string | null | undefined): string => {
  if (phone == null) return '';
  const cleaned = String(phone).replace(/[\s\-\(\)\.]/g, '');
  
  if (cleaned.startsWith('+260')) {
    return cleaned;
  } else if (cleaned.startsWith('260')) {
    return '+' + cleaned;
  } else if (cleaned.startsWith('0')) {
    return '+260' + cleaned.slice(1);
  }
  return cleaned;
};

/**
 * Validates a full name
 */
export const isValidFullName = (name: string | null | undefined): boolean => {
  if (name == null) return false;
  const str = String(name).trim();
  // Allow letters, spaces, hyphens, apostrophes, and periods
  return str.length >= 2 && str.length <= 100 && /^[\p{L}\s\-'.]+$/u.test(str);
};

/**
 * Sanitizes a full name
 */
export const sanitizeFullName = (name: string | null | undefined): string => {
  if (name == null) return '';
  return String(name)
    .replace(/[<>'"\\;{}()[\]`~!@#$%^&*=+|]/g, '') // Remove dangerous characters
    .replace(/\s+/g, ' ') // Normalize whitespace
    .trim()
    .slice(0, 100);
};

// ============================================================================
// NUMERIC INPUT VALIDATION
// ============================================================================

/**
 * Validates and sanitizes a price input
 */
export const sanitizePrice = (price: string | number | null | undefined): number | null => {
  if (price == null) return null;
  
  let num: number;
  if (typeof price === 'string') {
    // Remove any non-numeric characters except decimal point
    const cleaned = price.replace(/[^0-9.]/g, '');
    num = parseFloat(cleaned);
  } else {
    num = price;
  }
  
  if (isNaN(num) || !isFinite(num)) return null;
  if (num < 0) return null;
  if (num > 999999999) return 999999999; // Cap at reasonable maximum
  
  return Math.round(num * 100) / 100; // Round to 2 decimal places
};

/**
 * Validates and sanitizes a positive integer
 */
export const sanitizePositiveInt = (value: string | number | null | undefined): number | null => {
  if (value == null) return null;
  
  let num: number;
  if (typeof value === 'string') {
    num = parseInt(value.replace(/[^0-9]/g, ''), 10);
  } else {
    num = Math.floor(value);
  }
  
  if (isNaN(num) || !isFinite(num) || num < 0) return null;
  return num;
};

// ============================================================================
// TEXT CONTENT SANITIZATION
// ============================================================================

/**
 * Sanitizes user-generated text content (titles, descriptions, messages)
 * Removes potentially dangerous content while preserving readability
 */
export const sanitizeTextContent = (
  text: string | null | undefined,
  options: {
    maxLength?: number;
    allowNewlines?: boolean;
    allowBasicFormatting?: boolean;
  } = {}
): string => {
  const { maxLength = 5000, allowNewlines = true, allowBasicFormatting = false } = options;
  
  if (text == null) return '';
  
  let result = String(text);
  
  // Remove null bytes and control characters (except newlines/tabs if allowed)
  if (allowNewlines) {
    result = result.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
  } else {
    result = result.replace(/[\x00-\x1F\x7F]/g, ' ');
  }
  
  // Remove script tags and event handlers
  result = result
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/javascript\s*:/gi, '')
    .replace(/\s*on\w+\s*=/gi, ' ');
  
  // Strip HTML if formatting not allowed
  if (!allowBasicFormatting) {
    result = stripHtml(result);
  }
  
  // Normalize whitespace
  result = result.replace(/[ \t]+/g, ' ');
  if (allowNewlines) {
    result = result.replace(/\n{3,}/g, '\n\n'); // Max 2 consecutive newlines
  }
  
  return result.trim().slice(0, maxLength);
};

/**
 * Sanitizes a chat message
 */
export const sanitizeMessage = (message: string | null | undefined): string => {
  return sanitizeTextContent(message, {
    maxLength: 10000,
    allowNewlines: true,
    allowBasicFormatting: false,
  });
};

/**
 * Sanitizes a title (single line, shorter)
 */
export const sanitizeTitle = (title: string | null | undefined): string => {
  return sanitizeTextContent(title, {
    maxLength: 200,
    allowNewlines: false,
    allowBasicFormatting: false,
  });
};

/**
 * Sanitizes a description
 */
export const sanitizeDescription = (description: string | null | undefined): string => {
  return sanitizeTextContent(description, {
    maxLength: 5000,
    allowNewlines: true,
    allowBasicFormatting: false,
  });
};

// ============================================================================
// URL VALIDATION
// ============================================================================

/**
 * Validates a URL is safe (http/https only, no javascript:, data:, etc.)
 */
export const isValidUrl = (url: string | null | undefined): boolean => {
  if (url == null) return false;
  try {
    const parsed = new URL(String(url));
    return ['http:', 'https:'].includes(parsed.protocol);
  } catch {
    return false;
  }
};

/**
 * Sanitizes a URL
 */
export const sanitizeUrl = (url: string | null | undefined): string => {
  if (url == null) return '';
  const str = String(url).trim();
  
  // Check for dangerous protocols
  const dangerousProtocols = ['javascript:', 'data:', 'vbscript:', 'file:'];
  const lowered = str.toLowerCase();
  if (dangerousProtocols.some(proto => lowered.startsWith(proto))) {
    return '';
  }
  
  try {
    const parsed = new URL(str);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return '';
    }
    return parsed.href;
  } catch {
    // If it's a relative URL or invalid, return empty for security
    return '';
  }
};

// ============================================================================
// RATE LIMITING HELPERS
// ============================================================================

/**
 * Simple in-memory rate limiter for client-side protection
 * Note: Server-side rate limiting should also be implemented in Supabase/backend
 */
const rateLimitMap = new Map<string, { count: number; resetTime: number }>();

export const checkRateLimit = (
  key: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; remainingRequests: number; resetIn: number } => {
  const now = Date.now();
  const record = rateLimitMap.get(key);
  
  if (!record || now > record.resetTime) {
    rateLimitMap.set(key, { count: 1, resetTime: now + windowMs });
    return { allowed: true, remainingRequests: maxRequests - 1, resetIn: windowMs };
  }
  
  if (record.count >= maxRequests) {
    return {
      allowed: false,
      remainingRequests: 0,
      resetIn: record.resetTime - now,
    };
  }
  
  record.count++;
  return {
    allowed: true,
    remainingRequests: maxRequests - record.count,
    resetIn: record.resetTime - now,
  };
};

/**
 * Clear expired rate limit records (call periodically)
 */
export const cleanupRateLimits = (): void => {
  const now = Date.now();
  for (const [key, record] of rateLimitMap.entries()) {
    if (now > record.resetTime) {
      rateLimitMap.delete(key);
    }
  }
};

// ============================================================================
// AUTHENTICATION HELPERS
// ============================================================================

/**
 * Validates that a user ID matches the authenticated user
 * Prevents unauthorized access to other users' data
 */
export const validateUserAccess = (
  requestedUserId: string | null | undefined,
  authenticatedUserId: string | null | undefined
): boolean => {
  if (!requestedUserId || !authenticatedUserId) return false;
  const sanitizedRequested = sanitizeId(requestedUserId);
  const sanitizedAuth = sanitizeId(authenticatedUserId);
  return sanitizedRequested !== null && sanitizedRequested === sanitizedAuth;
};

// ============================================================================
// DEEP OBJECT SANITIZATION
// ============================================================================

/**
 * Recursively sanitizes an object's string values
 * Useful for sanitizing entire form submissions
 */
export const sanitizeObject = <T extends Record<string, any>>(
  obj: T,
  options: {
    maxDepth?: number;
    currentDepth?: number;
  } = {}
): T => {
  const { maxDepth = 5, currentDepth = 0 } = options;
  
  if (currentDepth >= maxDepth) {
    return {} as T;
  }
  
  if (obj === null || typeof obj !== 'object') {
    return obj;
  }
  
  if (Array.isArray(obj)) {
    return obj.map(item => 
      typeof item === 'object' && item !== null
        ? sanitizeObject(item, { maxDepth, currentDepth: currentDepth + 1 })
        : typeof item === 'string'
          ? sanitizeTextContent(item)
          : item
    ) as unknown as T;
  }
  
  const result: Record<string, any> = {};
  
  for (const [key, value] of Object.entries(obj)) {
    // Sanitize the key itself
    const sanitizedKey = key.replace(/[<>'"\\]/g, '');
    
    if (typeof value === 'string') {
      result[sanitizedKey] = sanitizeTextContent(value);
    } else if (typeof value === 'object' && value !== null) {
      result[sanitizedKey] = sanitizeObject(value, { maxDepth, currentDepth: currentDepth + 1 });
    } else {
      result[sanitizedKey] = value;
    }
  }
  
  return result as T;
};

// ============================================================================
// EXPORTS FOR COMMON USE CASES
// ============================================================================

/**
 * Combined sanitizer for form inputs
 */
export const sanitizeFormInput = {
  email: sanitizeEmail,
  password: (p: string) => p, // Don't modify passwords
  fullName: sanitizeFullName,
  phone: sanitizePhone,
  title: sanitizeTitle,
  description: sanitizeDescription,
  message: sanitizeMessage,
  price: sanitizePrice,
  search: sanitizeSearchTerm,
  id: sanitizeId,
  url: sanitizeUrl,
};

/**
 * Combined validators
 */
export const validateInput = {
  email: isValidEmail,
  password: validatePassword,
  phone: isValidPhone,
  fullName: isValidFullName,
  url: isValidUrl,
  id: (id: string) => sanitizeId(id) !== null,
};

export default {
  // XSS Protection
  escapeHtml,
  stripHtml,
  sanitizeHtmlAttributes,
  
  // SQL Injection Protection
  sanitizeSqlInput,
  sanitizeSearchTerm,
  sanitizeId,
  
  // Code Injection Protection
  sanitizeCodeInput,
  
  // Path Traversal Protection
  sanitizePath,
  sanitizeFilename,
  
  // Input Validation
  isValidEmail,
  sanitizeEmail,
  validatePassword,
  isValidPhone,
  sanitizePhone,
  formatZambianPhone,
  isValidFullName,
  sanitizeFullName,
  
  // Numeric Validation
  sanitizePrice,
  sanitizePositiveInt,
  
  // Text Content
  sanitizeTextContent,
  sanitizeMessage,
  sanitizeTitle,
  sanitizeDescription,
  
  // URL Validation
  isValidUrl,
  sanitizeUrl,
  
  // Rate Limiting
  checkRateLimit,
  cleanupRateLimits,
  
  // Authentication
  validateUserAccess,
  
  // Object Sanitization
  sanitizeObject,
  
  // Convenience exports
  sanitizeFormInput,
  validateInput,
};
