export type UserRole = 'admin' | 'teacher' | 'student';

export type AccountStatus = 'active' | 'inactive';

export interface UserAccount {
  uid: string;
  email: string;
  username?: string;
  displayName: string;
  role: UserRole;
  status: AccountStatus;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Course {
  id: string;
  institutionId: string;
  code: string;
  name: string;
  department: string;
  totalSemesters: number;
  status: 'active' | 'archived';
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ClassSection {
  id: string;
  institutionId: string;
  name: string;
  courseId: string;
  semester: number;
  section: string;
  academicYear: string;
  createdAt: string;
  updatedAt: string;
}

export interface Subject {
  id: string;
  institutionId: string;
  code: string;
  name: string;
  courseId: string;
  classId: string;
  semester: number;
  teacherId: string;
  teacherUid: string;
  credits: number;
  createdAt: string;
  updatedAt: string;
}

export interface Teacher {
  id: string;
  institutionId: string;
  uid: string;
  employeeId: string;
  name: string;
  email?: string;
  department: string;
  qualification?: string;
  status: AccountStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Student {
  id: string;
  institutionId: string;
  uid: string;
  rollNumber: string;
  name: string;
  email?: string;
  courseId: string;
  classId: string;
  semester: number;
  section: string;
  teacherUids: string[];
  status: AccountStatus;
  createdAt: string;
  updatedAt: string;
}

export type WeekDay = 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday';

export interface Schedule {
  id: string;
  institutionId: string;
  subjectId: string;
  classId: string;
  teacherId: string;
  teacherUid: string;
  dayOfWeek: WeekDay;
  startTime: string;
  endTime: string;
  room: string;
  topic?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AttendanceRecord {
  id: string;
  institutionId: string;
  date: string;
  subjectId: string;
  classId: string;
  studentId: string;
  studentUid: string;
  teacherUid: string;
  status: 'Present' | 'Absent';
  createdAt: string;
  updatedAt: string;
}

export interface MCQQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  marks: number;
}

export interface Test {
  id: string;
  institutionId: string;
  title: string;
  subjectId: string;
  classId: string;
  teacherId: string;
  teacherUid: string;
  date: string;
  startTime: string;
  durationMinutes: number;
  totalMarks: number;
  published: boolean;
  resultsPublished: boolean;
  allowRetake: boolean;
  questions: MCQQuestion[];
  createdAt: string;
  updatedAt: string;
}

export interface TestAttempt {
  id: string;
  institutionId: string;
  testId: string;
  subjectId: string;
  studentId: string;
  studentUid: string;
  teacherUid: string;
  answers: Record<string, number>;
  score: number;
  totalMarks: number;
  percentage: number;
  status: 'submitted' | 'graded';
  feedback?: string;
  submittedAt: string;
  updatedAt: string;
}

export interface Assignment {
  id: string;
  institutionId: string;
  title: string;
  description: string;
  subjectId: string;
  classId: string;
  teacherId: string;
  teacherUid: string;
  deadline: string;
  maxMarks: number;
  attachmentUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Submission {
  id: string;
  institutionId: string;
  assignmentId: string;
  studentId: string;
  studentUid: string;
  teacherUid: string;
  submissionText: string;
  fileUrl?: string;
  status: 'pending' | 'completed' | 'graded';
  marks?: number;
  feedback?: string;
  submittedAt: string;
  updatedAt: string;
}

export interface StudyMaterial {
  id: string;
  institutionId: string;
  title: string;
  description?: string;
  subjectId: string;
  classId: string;
  teacherId: string;
  teacherUid: string;
  type: 'pdf' | 'video' | 'link' | 'notes';
  url: string;
  createdAt: string;
  updatedAt: string;
}

export interface Announcement {
  id: string;
  institutionId: string;
  title: string;
  content: string;
  audience: 'all' | 'teachers' | 'students';
  authorUid: string;
  authorName: string;
  authorRole: 'admin' | 'teacher';
  createdAt: string;
  updatedAt: string;
}

export interface NotificationItem {
  id: string;
  institutionId: string;
  recipientUid: string;
  audience: 'all' | 'teachers' | 'students' | 'user';
  title: string;
  message: string;
  category: 'test' | 'schedule' | 'assignment' | 'announcement' | 'grade';
  isRead: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface EtutorDataset {
  users: UserAccount[];
  courses: Course[];
  classes: ClassSection[];
  subjects: Subject[];
  teachers: Teacher[];
  students: Student[];
  schedules: Schedule[];
  attendance: AttendanceRecord[];
  tests: Test[];
  test_attempts: TestAttempt[];
  assignments: Assignment[];
  submissions: Submission[];
  study_materials: StudyMaterial[];
  announcements: Announcement[];
  notifications: NotificationItem[];
}
