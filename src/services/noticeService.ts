import { supabase } from '../config/supabase';
import { sendBulkPushNotifications, shouldAppSendPush } from './pushNotificationService';

interface UserIdRow {
  id: string;
}

export interface NoticeInput {
  title: string;
  message: string;
  actionUrl?: string;
  createdBy?: string;
  /**
   * Limit delivery to students at one campus.
   *
   * A union leader speaks for their own campus, so a CBU leader's notice must
   * not reach UNZA. Omitted (or 'Both') means every student, which is what an
   * admin sends.
   */
  university?: string | null;
}

export interface NoticeResult {
  recipients: number;
}

/**
 * Send a notice (system notification) to student accounts.
 */
export const sendNoticeToAllStudents = async ({
  title,
  message,
  actionUrl,
  createdBy,
  university,
}: NoticeInput): Promise<NoticeResult> => {
  let query = supabase.from('users').select('id').eq('role', 'student');

  // 'Both' is the value the pickers use for "all campuses" - as a filter it
  // would match only the students who literally chose that, so it is treated
  // as no filter at all.
  if (university && university !== 'Both') {
    query = query.eq('university', university);
  }

  const { data: students, error: studentsError } = await query;

  if (studentsError) {
    throw studentsError;
  }

  const studentList = (students || []) as UserIdRow[];

  if (studentList.length === 0) {
    return { recipients: 0 };
  }

  // Create notifications using secure RPC (bypasses RLS safely)
  const notificationData = {
    actionUrl: actionUrl ?? null,
    createdBy: createdBy ?? null,
    university: university ?? null,
  };

  // Insert notifications for each student using secure RPC
  const insertPromises = studentList.map(({ id }) =>
    supabase.rpc('create_notification', {
      p_user_id: id,
      p_type: 'system',
      p_title: title,
      p_message: message,
      p_data: notificationData,
    })
  );

  const results = await Promise.all(insertPromises);
  const failedInserts = results.filter(r => r.error);
  
  if (failedInserts.length > 0) {
    console.error('Some notifications failed to insert:', failedInserts[0].error);
  }

  if (await shouldAppSendPush()) {
    const studentIds = studentList.map(({ id }) => id);
    await sendBulkPushNotifications(studentIds, title, message, {
      actionUrl: actionUrl ?? null,
      createdBy: createdBy ?? null,
      university: university ?? null,
    });
  }

  return { recipients: studentList.length };
};
