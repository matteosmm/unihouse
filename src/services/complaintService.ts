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

const isCbuUniversity = (value?: string | null): boolean => {
  const normalized = (value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
  return ['cbu', 'copperbeltuniversity', 'thecopperbeltuniversity'].includes(normalized);
};

const getComplaintCaller = async (): Promise<{
  id: string;
  role: string;
  university?: string | null;
} | null> => {
  const { data: authData } = await supabase.auth.getUser();
  if (!authData.user) return null;

  const { data, error } = await supabase
    .from('users')
    .select('id, role, university')
    .eq('id', authData.user.id)
    .maybeSingle();
  if (error) throw error;
  return data;
};

const assertComplaintInCallerScope = async (complaintId: string): Promise<void> => {
  const caller = await getComplaintCaller();
  if (caller?.role !== 'minister') return;

  const { data: complaint, error: complaintError } = await supabase
    .from('complaints')
    .select('student_id')
    .eq('id', complaintId)
    .maybeSingle();
  if (complaintError) throw complaintError;
  if (!complaint) throw new Error('Complaint not found.');

  const { data: student, error: studentError } = await supabase
    .from('users')
    .select('university')
    .eq('id', complaint.student_id)
    .maybeSingle();
  if (studentError) throw studentError;
  if (!isCbuUniversity(student?.university)) {
    throw new Error('This complaint is outside your CBU scope.');
  }
};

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
    const [{ data: staff }, { data: student }] = await Promise.all([
      supabase
      .from('users')
      .select('id, role, university')
      .in('role', ['minister', 'admin']),
      supabase.from('users').select('university').eq('id', input.studentId).maybeSingle(),
    ]);

    const relevantStaff = (staff ?? []).filter(
      (member) => member.role === 'admin' || isCbuUniversity(student?.university) && isCbuUniversity(member.university)
    );
    for (const member of relevantStaff) {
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
  const caller = await getComplaintCaller();
  const studentRelation = caller?.role === 'minister'
    ? `student:users!student_id!inner(${STUDENT_FIELDS})`
    : `student:users!student_id(${STUDENT_FIELDS})`;
  let query = supabase
    .from('complaints')
    .select(`*, ${studentRelation}`)
    .order('created_at', { ascending: false });

  if (caller?.role === 'minister') {
    query = query.in('student.university', ['CBU', 'Copperbelt University', 'The Copperbelt University']);
  }
  if (status && status !== 'all') {
    query = query.eq('status', status);
  }

  const { data, error } = await query;
  if (error) throw error;
  const complaints = (data ?? []) as Complaint[];
  return caller?.role === 'minister'
    ? complaints.filter((complaint) => isCbuUniversity(complaint.student?.university))
    : complaints;
};

export const getComplaint = async (complaintId: string): Promise<Complaint | null> => {
  const caller = await getComplaintCaller();
  const studentRelation = caller?.role === 'minister'
    ? `student:users!student_id!inner(${STUDENT_FIELDS})`
    : `student:users!student_id(${STUDENT_FIELDS})`;
  let query = supabase
    .from('complaints')
    .select(`*, ${studentRelation}`)
    .eq('id', complaintId);
  if (caller?.role === 'minister') {
    query = query.in('student.university', ['CBU', 'Copperbelt University', 'The Copperbelt University']);
  }
  const { data, error } = await query.maybeSingle();

  if (error) throw error;
  if (caller?.role === 'minister' && !isCbuUniversity((data as Complaint | null)?.student?.university)) {
    return null;
  }
  return (data as Complaint) ?? null;
};

export const getComplaintResponses = async (
  complaintId: string
): Promise<ComplaintResponse[]> => {
  await assertComplaintInCallerScope(complaintId);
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
  await assertComplaintInCallerScope(params.complaintId);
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
  await assertComplaintInCallerScope(params.complaintId);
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
  const caller = await getComplaintCaller();
  if (caller?.role === 'minister') {
    const complaints = await getAllComplaints('all');
    return complaints.filter((complaint) =>
      complaint.status === 'open' || complaint.status === 'in_progress'
    ).length;
  }

  const { count, error } = await supabase
      .from('complaints')
      .select('*', { count: 'exact', head: true })
      .in('status', ['open', 'in_progress']);

    if (error) throw error;
    return count ?? 0;
};
