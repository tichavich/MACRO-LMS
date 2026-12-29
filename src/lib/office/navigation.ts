import {
  Activity,
  CalendarDays,
  HeartHandshake,
  Contact,
  History,
  Settings,
  LayoutDashboard,
  LibraryBig,
  Users,
  BookOpen,
  UserCheck,
  FileUp,
  ShieldCheck,
  ClipboardCheck,
} from '@lucide/svelte'
export type Viewer = { id?: string; role: string; display_name: string; code: string }
export const roles: Record<string, string> = {
  TEACHER: 'ครูผู้สอน',
  ADMIN: 'ผู้ดูแลระบบ',
  REGISTRAR: 'งานทะเบียน',
  STUDENT: 'นักเรียน',
  GUARDIAN: 'ผู้ปกครอง',
}
export function isStaff(role: string) {
  return ['TEACHER', 'ADMIN', 'REGISTRAR'].includes(role)
}
export function navigation(role: string) {
  return [
    { href: '/portal', label: 'แดชบอร์ด', icon: LayoutDashboard },
    { href: '/portal?view=rooms', label: 'ห้องเรียนและรายชื่อ', icon: Users },
    ...(role === 'TEACHER'
      ? [
          { href: '/portal?view=alerts', label: 'ติดตามผู้เรียน', icon: UserCheck },
          { href: '/studio', label: 'สร้างหน่วยการเรียนรู้', icon: BookOpen },
        ]
      : [{ href: '/portal?view=import', label: 'นำเข้ารายชื่อ', icon: FileUp }]),
    ...(role === 'ADMIN'
      ? [
          { href: '/portal?view=setup', label: 'ตั้งค่าโรงเรียน', icon: Settings },
          { href: '/portal?view=members', label: 'บัญชีผู้ใช้', icon: Contact },
          { href: '/portal?view=teaching', label: 'มอบหมายครู', icon: BookOpen },
          { href: '/portal?view=families', label: 'ผู้ปกครองและนักเรียน', icon: HeartHandshake },
          { href: '/portal?view=calendar', label: 'ปฏิทินวันหยุด', icon: CalendarDays },
          { href: '/portal?view=monitor', label: 'สถานะระบบ', icon: Activity },
          { href: '/portal?view=history', label: 'ประวัติการดำเนินการ', icon: History },
          { href: '/portal?view=rights', label: 'สิทธิ์ในโรงเรียน', icon: ShieldCheck },
        ]
      : []),
    role === 'REGISTRAR'
      ? { href: '/portal?view=results', label: 'ตรวจยอดรายคน', icon: ClipboardCheck }
      : { href: '/portal/catalog', label: 'จัดการหลักสูตรสาธารณะ', icon: LibraryBig },
  ]
}
