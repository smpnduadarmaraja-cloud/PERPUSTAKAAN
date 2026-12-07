export type UserRole = 'admin' | 'petugas';
export type MemberType = 'siswa' | 'guru';
export type MemberStatus = 'aktif' | 'nonaktif';
export type LoanStatus = 'dipinjam' | 'dikembalikan' | 'hilang';

export interface StaffAccount {
  id: number;
  username: string;
  full_name: string;
  email: string;
  role: UserRole;
  is_active: number;
  created_at: string;
}

export interface SchoolSettings {
  id: number;
  school_name: string;
  school_npsn: string;
  school_address: string;
  school_phone: string;
  school_email: string;
  school_website: string;
  headmaster_name: string;
  librarian_name: string;
  academic_year: string;
  logo_url: string;
  accent_color: string;
  theme_mode: 'light' | 'dark';
  student_max_books: number;
  student_loan_days: number;
  teacher_max_books: number;
  teacher_loan_days: number;
  fine_per_day: number;
  max_renewals: number;
  card_note: string;
  updated_at?: string;
}

export interface PublicBranding {
  school_name: string;
  academic_year: string;
  logo_url: string;
  accent_color: string;
  theme_mode: 'light' | 'dark';
}

export interface Category {
  id: number;
  code: string;
  name: string;
  shelf_prefix: string;
  description: string;
  book_count?: number;
  copy_count?: number;
}

export interface SchoolClass {
  id: number;
  name: string;
  member_type: MemberType;
  academic_year: string;
  member_count?: number;
}

export interface Book {
  id: number;
  code: string;
  isbn: string;
  title: string;
  category_id: number;
  category_name?: string;
  category_code?: string;
  author: string;
  publisher: string;
  publish_year: number;
  pages: number;
  shelf_location: string;
  stock_total: number;
  stock_available: number;
  borrowed_count?: number;
  cover_url: string;
  description: string;
  created_at: string;
  updated_at: string;
}

export interface Member {
  id: number;
  member_code: string;
  identity_number: string;
  full_name: string;
  member_type: MemberType;
  class_name: string;
  gender: 'L' | 'P';
  phone: string;
  email: string;
  address: string;
  photo_url: string;
  status: MemberStatus;
  joined_at: string;
  active_loans_count?: number;
  active_books_qty?: number;
  overdue_count?: number;
  total_loans_count?: number;
  unpaid_fine?: number;
  created_at?: string;
}

export interface Loan {
  id: number;
  loan_code: string;
  member_id: number;
  member_code: string;
  member_name: string;
  member_type: MemberType;
  member_class: string;
  member_phone: string;
  book_id: number;
  book_code: string;
  book_title: string;
  book_author: string;
  book_cover: string;
  category_name: string;
  staff_id: number | null;
  staff_name: string;
  quantity: number;
  borrow_date: string;
  due_date: string;
  return_date: string | null;
  status: LoanStatus;
  fine_amount: number;
  fine_paid: number;
  renewal_count: number;
  notes: string;
  days_late: number;
  estimated_fine: number;
  is_overdue: boolean;
  created_at: string;
}

export interface DashboardData {
  summary: {
    totalTitles: number;
    totalCopies: number;
    availableCopies: number;
    borrowedCopies: number;
    totalMembers: number;
    activeMembers: number;
    studentCount: number;
    teacherCount: number;
    activeLoansCount: number;
    returnedCount: number;
    overdueCount: number;
    unpaidFinesTotal: number;
    paidFinesTotal: number;
  };
  circulationSeries: Array<{
    date: string;
    label: string;
    peminjaman: number;
    pengembalian: number;
  }>;
  categoryDistribution: Array<{
    name: string;
    code: string;
    titles: number;
    copies: number;
  }>;
  overdueLoans: Loan[];
  recentLoans: Loan[];
  topBooks: Array<{
    id: number;
    code: string;
    title: string;
    author: string;
    cover_url: string;
    category_name: string;
    loan_times: number;
    stock_available: number;
    stock_total: number;
  }>;
}

export type ActivePage =
  | 'dashboard'
  | 'books'
  | 'members'
  | 'loans'
  | 'borrowed'
  | 'overdue'
  | 'reports'
  | 'settings';
