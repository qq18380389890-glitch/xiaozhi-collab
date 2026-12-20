import { RadioGroup } from '../components/Choice'
import { useState } from 'react'
import * as I from '../icons'
import {
  Button,
  Check,
  DateRange,
  IconButton,
  MultiSelect,
  Popover,
  Select,
  Avatar,
  cx,
} from '../components/ui'
import { useData } from '../store'
import { me } from '../domain/types'
import { addDays } from '../domain/utils'

export type ScheduleFilter = { people: string[]; status: string; from: string; to: string }
export const initialDates = () => ({ from: addDays(-5), to: addDays(20) })
const statuses = [{ label: '全部状态', value: '' }, '待启动', '进行中', '已完成', '未开始']

export function ScheduleFields({
  filters,
  mine,
  set,
}: {
  filters: ScheduleFilter
  mine: boolean
  set: (f: ScheduleFilter) => void
}) {
  const { members } = useData()
  function patch(f: Partial<ScheduleFilter>) {
    set({ ...filters, ...f })
  }
  const { people, status, from, to } = filters
  const active = members.filter((m) => !m.removed)
  const groups = Array.from(new Set(active.map((m) => m.group)))
  const optionList = [
    ...active.map((m) => ({
      label: m.name + '（' + m.dept + '）',
      value: m.id,
      icon: <Avatar id={m.id} size={24} />,
      keywords: m.group + ' ' + m.role,
    })),
    ...groups.map((g) => ({
      label: g,
      value: 'group:' + g,
      icon: (
        <span className="schedule-group-icon">
          <I.Flag size={16} />
        </span>
      ),
      section: '业务组',
    })),
  ]
  return (
    <>
      <div className="schedule-field">
        <span>人员</span>
        <MultiSelect
          values={mine ? [me] : people}
          setValues={(values) => patch({ people: values })}
          options={optionList}
          disabled={mine}
          label="选择人员"
          placeholder="全部人员"
          tags={2}
          endIcon={<I.UserPlus size={16} />}
          searchable
          minWidth={240}
        />
      </div>
      <div className="schedule-field">
        <span>状态</span>
        <Select
          value={status}
          onChange={(status) => patch({ status })}
          options={statuses}
          label="按状态筛选排期"
          emptyLabel="请选择"
        />
      </div>
      <div className="schedule-field schedule-range">
        <span>时间</span>
        <DateRange start={from} end={to} set={(from, to) => patch({ from, to })} clearable />
      </div>
    </>
  )
}
export function FilterButton({
  filters,
  set,
  mine,
}: {
  filters: ScheduleFilter
  mine: boolean
  set: (f: ScheduleFilter) => void
}) {
  const [open, toggle] = useState(false),
    [draft, edit] = useState(filters)
  const count =
    Number(!!filters.people.length || mine) +
    Number(!!filters.status) +
    Number(!!filters.from || !!filters.to)
  return (
    <Popover
      width={480}
      open={open}
      onChange={(v) => {
        if (v) edit(filters)
        toggle(v)
      }}
      content={
        <div className="schedule-pop">
          <h2>设置筛选条件</h2>
          <ScheduleFields filters={draft} set={edit} mine={mine} />
          <div className="schedule-pop-foot">
            <Button onClick={() => toggle(false)}>取消</Button>
            <Button
              variant="primary"
              onClick={() => {
                set(draft)
                toggle(false)
              }}
            >
              确定
            </Button>
          </div>
        </div>
      }
    >
      <Button
        className={cx('filter-compact', count && 'filters-on')}
        aria-label={'设置筛选条件，已选' + count + '项'}
      >
        <I.Funnel size={15} />
        {count ? '·' + count : '筛选'}
      </Button>
    </Popover>
  )
}

type ControlProps = { ownership: boolean; timing: '工时' | '排期'; occupancy: '工时' | '排期' }
export const defaultControls: ControlProps = { ownership: true, timing: '工时', occupancy: '排期' }
export function ScheduleOptions({
  value,
  set,
}: {
  value: ControlProps
  set: (x: ControlProps) => void
}) {
  return (
    <Popover
      width={142}
      align="end"
      content={
        <div className="schedule-options">
          <div>名称</div>
          <Check checked={value.ownership} onChange={(ownership) => set({ ...value, ownership })}>
            展示工单归属
          </Check>
          {(['timing', 'occupancy'] as const).map((k, j) => (
            <section key={k}>
              <div>{j ? '占用' : '时间'}</div>
              <RadioGroup<'工时' | '排期'>
                vertical
                label={j ? '占用展示' : '时间展示'}
                value={value[k]}
                onChange={(name) => set({ ...value, [k]: name })}
                options={(['工时', '排期'] as const).map((name) => ({
                  value: name,
                  label: '展示' + name + (j ? '占用' : '规划'),
                }))}
              />
            </section>
          ))}
        </div>
      }
    >
      <IconButton label="排期展示设置" icon={I.Gear} small />
    </Popover>
  )
}
export function ScheduleLegend({ grouped }: { grouped: boolean }) {
  const groups = [
    ['占用情况', '冲突', '忙碌', '空闲'],
    ['工单状态', '已完成', '进行中', '待启动', '未开始'],
    ['假期', '请假'],
  ]
  return (
    <Popover
      width={grouped ? 94 : 240}
      align="end"
      content={
        grouped ? (
          <div className="schedule-legend">
            {groups.map(([title, ...values], i) => (
              <section key={title}>
                <div>{title}</div>
                {values.map((s, k) => (
                  <span key={s}>
                    <i className={'legend-' + i + k} />
                    {s}
                  </span>
                ))}
              </section>
            ))}
          </div>
        ) : (
          <div className="col">
            <strong>甘特图操作</strong>
            <p>单击色条查看详情。拖动色条调整排期，拖动两端改变起止时间。聚焦后也可按左右键微调。</p>
          </div>
        )
      }
    >
      <IconButton label="排期说明" icon={I.Info} small />
    </Popover>
  )
}
