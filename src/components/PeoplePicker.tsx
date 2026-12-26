import { Avatar, MultiSelect } from './ui'
import { useData } from '../store'
import type { Workspace } from '../domain/types'
import { groupNames, memberTeams } from '../domain/access'
import { who } from '../domain/utils'
import * as I from '../icons'

export function personLabel(w: Workspace, id: string) {
  if (id === 'self') return '自己（当前账号）'
  if (id.startsWith('team:') || id.startsWith('group:')) return id.slice(id.indexOf(':') + 1)
  return who(w, id)
}
export function PeoplePicker({
  label,
  values,
  setValues,
  placeholder = '请选择',
  self = false,
  groups = true,
  membersOnly = false,
  tags = 2,
  disabled = false,
}: {
  label: string
  values: string[]
  setValues: (v: string[]) => void
  placeholder?: string
  self?: boolean
  groups?: boolean
  membersOnly?: boolean
  tags?: number
  disabled?: boolean
}) {
  const w = useData()
  const members = w.members.filter((m) => !m.removed)
  const depts = [...new Set(members.map((m) => m.group))]
  const teams = groupNames(w)
  const opts = [
    ...(self
      ? [
          {
            label: personLabel(w, 'self'),
            value: 'self',
            section: '推荐',
            icon: <I.UserCircle weight="fill" color="var(--muted)" size={27} />,
          },
        ]
      : []),
    ...(groups && !membersOnly
      ? depts.map((d) => ({
          value: 'group:' + d,
          label: d,
          section: '业务组',
          icon: (
            <span className="people-icon">
              <I.TreeStructure size={15} weight="fill" />
            </span>
          ),
        }))
      : []),
    ...(groups && !membersOnly
      ? teams.map((d) => ({
          value: 'team:' + d,
          label: d,
          section: '用户组',
          icon: (
            <span className="people-icon team-icon">
              <I.Flag size={15} weight="fill" />
            </span>
          ),
        }))
      : []),
    ...members.map((m) => ({
      label: m.name,
      value: m.id,
      section: '成员',
      icon: <Avatar id={m.id} size={26} />,
      keywords: m.group + ' ' + memberTeams(m).join(' ') + ' ' + m.role,
    })),
  ]
  return (
    <MultiSelect
      label={label}
      values={values}
      disabled={disabled}
      setValues={setValues}
      options={opts}
      endIcon={<I.UserPlus size={16} />}
      searchable
      minWidth={200}
      tags={tags}
      selectedSummary={self && groups && !membersOnly}
      placeholder={placeholder}
    />
  )
}
