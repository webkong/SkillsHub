import { redirect } from "next/navigation"

export default function EditSkillPage({ params }: { params: { id: string } }) {
  redirect(`/dashboard/skills/${params.id}`)
}
