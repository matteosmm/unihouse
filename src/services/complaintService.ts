import { supabase } from '../config/supabase';
import {
  Complaint,
  ComplaintCategory,
  ComplaintResponse,
  ComplaintStatus,
} from '../types';
import { sendInstantNotification } from './realtimeNotificationService';

const STUDENT_FIELDS = 'id, full_name, email, avatar_url, university, phone';
const SENDER_FIELDS = 'id, full_name, avatar_url, role';

export interface SubmitComplaintInput {
  studentId: string;
  subject: string;
  description: string;
  category: ComplaintCategory;
  images?: string[];
}

/**
 * Student submits a new complaint. Notifies all ministers (and admins) so they
 * can triage it.
 */
export const submitComplaint = async (
  input: SubmitComplaintInput
): Promise<Complaint> => {
  const { data, error } = await supabase
    .from('complaints')
    .insert({
      student_id: input.studentId,
      subject: input.subject.trim(),
      description: input.description.trim(),
      category: input.category,
      images: input.images ?? [],
    })
    .select('*')
    .single();

  if (error) throw error;

  // Notify ministers + admins about the new complaint.
  try {
    const { data: staff } = await supabase
      .from('users')
      .select('id')
      .in('role', ['minister', 'admin']);

    for (const member of staff ?? []) {
      await sendInstantNotification(
        member.id,
        'complaint',
        'New Student Complaint',
        input.subject,
        { complaint_id: (data as Complaint).id }
      );
    }
  } catch (notifyError) {
    console.warn('Failed to notify staff about complaint:', notifyError);
  }

  return data as Complaint;
};

/**
 * Complaints submitted by a specific student (their own view).
 */
export const getMyComplaints = async (studentId: string): Promise<Complaint[]> => {
  const { data, error } = await supabase
    .from('complaints')
    .select('*')
    .eq('student_id', studentId)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return (data ?? []) as Complaint[];
};

/**
 * All complaints for the minister/admin management view, optionally filtered by
 * status.
 */
export const getAllComplaints = async (
  status?: ComplaintStatus | 'all'
): Promise<Complaint[]> => {
  let query = supabase
    .from('complaints')
    .select(`*, student:users!student_id(${STUDENT_FIELDS})`)
    .order('created_at', { ascending: false });

  if (status && status !== 'all') {
    query = query.eq('status', status);
  }

  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as Complaint[];
};

export const getComplaint = async (complaintId: string): Promise<Complaint | null> => {
  const { data, error } = await supabase
    .from('complaints')
    .select(`*, student:users!student_id(${STUDENT_FIELDS})`)
    .eq('id', complaintId)
    .maybeSingle();

  if (error) throw error;
  return (data as Complaint) ?? null;
};

export const getComplaintResponses = async (
  complaintId: string
): Promise<ComplaintResponse[]> => {
  const { data, error } = await supabase
    .from('complaint_responses')
    .select(`*, sender:users!sender_id(${SENDER_FIELDS})`)
    .eq('complaint_id', complaintId)
    .order('created_at', { ascending: true });

  if (error) throw error;
  return (data ?? []) as ComplaintResponse[];
};

/**
 * Add a message to a complaint thread. Notifies the other party.
 */
export const addComplaintResponse = async (params: {
  complaintId: string;
  senderId: string;
  message: string;
  notifyUserId?: string | null;
  notifyTitle?: string;
}): Promise<ComplaintResponse> => {
  const { data, error } = await supabase
    .from('complaint_responses')
    .insert({
      complaint_id: params.complaintId,
      sender_id: params.senderId,
      message: params.message.trim(),
    })
    .select(`*, sender:users!sender_id(${SENDER_FIELDS})`)
    .single();

  if (error) throw error;

  // Bump the complaint's updated_at so it re-sorts to the top.
  await supabase
    .from('complaints')
    .update({ updated_at: new Date().toISOString() })
    .eq('id', params.complaintId);

  if (params.notifyUserId && params.notifyUserId !== params.senderId) {
    try {
      await sendInstantNotification(
        params.notifyUserId,
        'complaint',
        params.notifyTitle ?? 'New reply on your complaint',
        params.message,
        { complaint_id: params.complaintId }
      );
    } catch (notifyError) {
      console.warn('Failed to notify about complaint response:', notifyError);
    }
  }

  return data as ComplaintResponse;
};

/**
 * Minister/admin updates the status (and optionally priority) of a complaint,
 * and notifies the student.
 */
export const updateComplaintStatus = async (params: {
  complaintId: string;
  status: ComplaintStatus;
  assignedTo?: string | null;
  notifyStudentId?: string | null;
}): Promise<void> => {
  const updates: Record<string, any> = { status: params.status };
  if (params.assignedTo !== undefined) {
    updates.assigned_to = params.assignedTo;
  }

  const { error } = await supabase
    .from('complaints')
    .update(updates)
    .eq('id', params.complaintId);

  if (error) throw error;

  if (params.notifyStudentId) {
    const label: Record<ComplaintStatus, string> = {
      open: 'reopened',
      in_progress: 'now being reviewed',
      resolved: 'marked as resolved',
      closed: 'closed',
    };
    try {
      await sendInstantNotification(
        params.notifyStudentId,
        'complaint',
        'Complaint Update',
        `Your complaint is ${label[params.status]}.`,
        { complaint_id: params.complaintId }
      );
    } catch (notifyError) {
      console.warn('Failed to notify student about status change:', notifyError);
    }
  }
};

export const getOpenComplaintCount = async (): Promise<number> => {
  const { count, error } = await supabase
    .from('complaints')
    .select('*', { count: 'exact', head: true })
    .in('status', ['open', 'in_progress']);

  if (error) throw error;
  return count ?? 0;
};
