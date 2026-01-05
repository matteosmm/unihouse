import { supabase } from '../config/supabase';
import { sendBulkPushNotifications } from './pushNotificationService';

interface UserIdRow {
  id: string;
}

export interface NoticeInput {
  title: string;
  message: string;
  actionUrl?: string;
  createdBy?: string;
}

export interface NoticeResult {
  recipients: number;
}

/**
 * Send a notice (system notification) to all student accounts
 */
export const sendNoticeToAllStudents = async ({
  title,
  message,
  actionUrl,
  createdBy,
}: NoticeInput): Promise<NoticeResult> => {
  const { data: students, error: studentsError } = await supabase
    .from('users')
    .select('id')
    .eq('role', 'student');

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

  // Send push notifications to all students
  const studentIds = studentList.map(({ id }) => id);
  await sendBulkPushNotifications(studentIds, title, message, {
    actionUrl: actionUrl ?? null,
    createdBy: createdBy ?? null,
  });

  return { recipients: studentList.length };
};
