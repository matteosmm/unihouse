import { User } from '../types';

/**
 * Check if an agent's trial has ended
 * For now, agents use all services for FREE - trial never ends
 * @param user - The user object
 * @returns always false - agents have unlimited free access
 */
export const hasTrialEnded = (user: User | null): boolean => {
  // Agents use all services for FREE - no trial restrictions
  return false;
};

/**
 * Check if an agent can upload content
 * @param user - The user object
 * @returns true if agent can upload, false otherwise
 */
export const canAgentUpload = (user: User | null): boolean => {
  if (!user || user.role !== 'agent') {
    return false;
  }

  // Agents can always upload - all services are FREE
  return true;
};

/**
 * Get trial status information for display
 * @param user - The user object
 * @returns object with trial status info
 */
export const getTrialStatusInfo = (user: User | null) => {
  if (!user || user.role !== 'agent') {
    return {
      isOnTrial: false,
      trialEnded: false,
      trialEndDate: null,
      message: '',
    };
  }

  // Agents have unlimited free access
  return {
    isOnTrial: false,
    trialEnded: false,
    trialEndDate: null,
    message: 'Free unlimited access',
  };
};
