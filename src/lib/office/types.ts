export type Room = { id: string; class_code: string; offering_code: string; term_code: string }
export type Person = { id: string; display_name: string; student_code: string }
export type Unit = { id: string; class_id: string; design: { title: string }; due: string }
export type Home = {
  rooms: Room[]
  rights: {
    display_name: string
    role: string
    active: number
    class_code: string | null
    can_confirm: number
    can_export: number
  }[]
  alerts: { run_id: string; phase: string; display_name: string }[]
}
