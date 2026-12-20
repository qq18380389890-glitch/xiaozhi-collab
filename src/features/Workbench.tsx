import { useState } from 'react'
import { app, useApp, useData } from '../store'
import { me, kinds, type Kind } from '../domain/types'
import { addDays, dateStr, ended, relevant, textMatch, today, who } from '../domain/utils'
import {
  Avatar,
  Button,
  cx,
  Dropdown,
  Empty,
  Fold,
  KindIcon,
  Search,
  IconButton,
  Status,
  Tabs,
} from '../components/ui'
import { RecoverSide, Split } from '../components/Shell'
import { Issues } from '../components/Issues'
import * as I from '../icons'
import { Schedule } from './Schedule'
const sections = ['我的待办', '我的排期', '我关注的', '我负责的'] as const
const sectionIcons = [I.CalendarCheck, I.CalendarBlank, I.Star, I.IdentificationCard]
const periods = ['当前待办', '即将到达', '持续跟进'] as const
type Period = (typeof periods)[number]
const hints: Record<Period, string> = {
  当前待办: '需要尽快办理的事务，养成“经常看，及时办”的好习惯，可以让你的工作井然有序',
  即将到达: '不需立即办理的事务，可以预知后续的工作安排，提前做好规划',
  持续跟进: '需要持续跟进的事务，随时关注，确保进度健康，交付达成目标',
}
const rules: Record<Kind, string[]> = {
  任务: [
    '任务负责人 等于 “自己（当前账号）”',
    '任务状态 不等于 “已完成”',
    '或',
    '工单负责人 等于 “自己（当前账号）”',
    '工单状态 不等于 “已完成”',
  ],
  缺陷: [
    '缺陷跟进QA 等于 “自己（当前账号）”',
    '缺陷状态 不等于 “关闭”',
    '或',
    '缺陷节点负责人 等于 “自己（当前账号）”',
    '节点状态 不等于 “已完成”',
  ],
  管线实例: [],
  反馈: [],
}
const ownerRules: Record<Kind, string[]> = {
  任务: ['任务负责人', '或', '工单负责人', '或', '任务责任PM', '或', '工单责任PM'],
  缺陷: ['缺陷跟进QA', '或', '缺陷节点负责人'],
  管线实例: [],
  反馈: [],
}
function WorkSidebar({ section }: { section: string }) {
  const data = useData()
  const [versions, setVersions] = useState(false)
  const [closed, fold] = useState<string[]>([])
  const participating = data.versions.filter(
    (v) =>
      v.owner === me ||
      data.items.some(
        (i) =>
          i.version === v.id && (relevant(i) || i.pm === me || i.tickets.some((t) => t.owner === me)),
      ),
  )
  const groups = [...new Set(participating.map((v) => v.milestone || '未分组'))]
  return (
    <>
      <div className="workspace-me row">
        <Avatar id={me} />
        {who(data, me)}（{data.members.find((m) => m.id === me)?.dept}）
      </div>
      <div className="side-group work-menu">
        {sections.map((s, j) => {
          const Icon = sectionIcons[j]
          return (
            <button
              className={cx('side-item', s === section && 'active')}
              key={s}
              onClick={() => app().go('工作台', { sub: s })}
            >
              <Icon weight="fill" size={17} />
              {s}
            </button>
          )
        })}
        <button className="side-item" aria-expanded={versions} onClick={() => setVersions((v) => !v)}>
          <I.Tag weight="fill" size={17} />
          当前参与版本
          {versions ? (
            <I.CaretCircleDown className="push" size={17} />
          ) : (
            <I.CaretCircleRight className="push" size={17} />
          )}
        </button>
        {versions &&
          groups.map((name) => {
            const list = participating.filter((v) => (v.milestone || '未分组') === name)
            const status = list.every((v) => v.status === '已完成')
              ? '已完成'
              : list.some((v) => v.status !== '未开始')
                ? '进行中'
                : '未开始'
            const open = !closed.includes(name)
            return (
              <div key={name} className="version-cluster">
                <button
                  className="sub-version cluster-toggle"
                  aria-expanded={open}
                  onClick={() => fold(open ? [...closed, name] : closed.filter((n) => n !== name))}
                >
                  <span className="row g4">
                    {open ? (
                      <I.CaretDown weight="fill" size={12} />
                    ) : (
                      <I.CaretRight weight="fill" size={12} />
                    )}
                    <I.Trophy weight="fill" size={16} color="var(--orange)" />
                    <span className="ell" data-tip={name}>
                      {name}
                    </span>
                    <Status value={status} />
                  </span>
                  <small>
                    {dateStr(list.map((v) => v.start).sort()[0])} -{' '}
                    {dateStr(
                      list
                        .map((v) => v.end)
                        .sort()
                        .at(-1),
                    )}
                  </small>
                </button>
                {open &&
                  list.map((v) => (
                    <button
                      className="sub-version"
                      key={v.id}
                      onClick={() => app().go('版本', { v: v.id })}
                    >
                      <span className="row g4">
                        <I.Tag weight="fill" size={16} color="var(--blue)" />
                        <span className="ell" data-tip={v.name}>
                          {v.name}
                        </span>
                        <Status value={v.status} />
                      </span>
                      <small>
                        {dateStr(v.start)} - {dateStr(v.end)}
                      </small>
                    </button>
                  ))}
              </div>
            )
          })}
      </div>
    </>
  )
}
export default function Workbench() {
  const data = useData(),
    route = useApp((s) => s.route)
  const section = sections.find((s) => s === route.sub) || sections[0]
  const [period, setPeriod] = useState<Period>(periods[0])
  const [tab, setTab] = useState<string>('全部待办')
  const [folded, setFolded] = useState<Kind[]>(['管线实例'])
  const [query, setSearch] = useState('')
  const [searching, search] = useState(false)
  const [long, setLong] = useState<Kind[]>([])
  const inbox = section === '我的待办'
  const mine = data.items.filter((i) => {
    if (section === '我关注的')
      return (
        i.following ||
        data.logs.some(
          (log) =>
            log.target === i.id && log.action === 'comment' && log.text.includes('@' + who(data, me)),
        )
      )
    if (section === '我负责的')
      return relevant(i) || (i.kind === '任务' && (i.pm === me || i.tickets.some((t) => t.owner === me)))
    if (section === '我的排期')
      return i.kind === '任务' && (i.owner === me || i.tickets.some((t) => t.owner === me))
    if (ended(i)) return false
    if (period === '持续跟进') return i.following
    if (!relevant(i)) return false
    if (i.unscheduled) return period === '当前待办'
    return period === '当前待办' ? i.start <= today() : i.start > today() && i.start <= addDays(7)
  })
  const tabs = inbox
    ? [
        '全部待办',
        ...kinds.filter(
          (k) => k !== '反馈' || period === '当前待办' || mine.some((i) => i.kind === '反馈'),
        ),
      ]
    : ['任务', '缺陷', '管线实例']
  const selected = tabs.includes(tab) ? tab : tabs[0]
  return (
    <Split sidebar={<WorkSidebar section={section} />}>
      {section === '我的排期' ? (
        <Schedule mine={mine} />
      ) : (
        <section className="panel content-panel work-panel with-scroll">
          <div className="row work-head">
            <RecoverSide />
            <h1>{section}</h1>
            {inbox ? (
              <>
                <span className="vline" />
                <Dropdown
                  width={103}
                  items={periods.map((label) => ({
                    label,
                    active: period === label,
                    onClick: () => {
                      setPeriod(label)
                      setSearch('')
                      setTab('全部待办')
                    },
                  }))}
                >
                  <Button small className="period-select">
                    {period}
                    <I.CaretDown weight="fill" size={11} />
                  </Button>
                </Dropdown>
                <div className="row work-hint">
                  <span className="vline" />
                  <I.Info size={16} />
                  <span className="ell">{hints[period]}</span>
                </div>
              </>
            ) : (
              <div className="row work-hint">
                <I.Info size={16} />
                <span className="ell">
                  {section === '我关注的'
                    ? '我关注了或被添加为关注人，以及其他人提及我的所有事项'
                    : '由我负责或参与的所有事项'}
                </span>
              </div>
            )}
            {selected !== '全部待办' && (
              <div className="work-find row push">
                {searching && <Search value={query} set={setSearch} autoFocus />}
                <IconButton
                  small
                  label={searching ? '结束搜索' : '搜索当前列表'}
                  icon={searching ? I.X : I.MagnifyingGlass}
                  onClick={() => {
                    search(!searching)
                    setSearch('')
                  }}
                />
              </div>
            )}
          </div>
          <div className={cx('work-switch', !inbox && 'personal-switch')}>
            <Tabs
              kind="segment"
              label="事项类型"
              items={tabs.map((k) => ({
                value: k,
                label: k,
                count: k === '全部待办' ? mine.length : mine.filter((x) => x.kind === k).length,
              }))}
              value={selected}
              set={(v) => {
                setTab(v)
                setSearch('')
              }}
            />
          </div>
          {inbox && selected === '全部待办' && !mine.length ? (
            <div className="work-finished">
              <Empty title="所有的事项都完成了！" />
            </div>
          ) : (
            <div className="work-groups">
              {kinds
                .filter((k) => selected === '全部待办' || selected === k)
                .map((kind) => {
                  const rows = mine.filter((i) => i.kind === kind && textMatch(i, query))
                  const open = selected !== '全部待办' || !folded.includes(kind)
                  const limit = selected === '全部待办' && !long.includes(kind)
                  const rule = inbox
                    ? rules[kind]
                    : section === '我关注的'
                      ? kind === '管线实例'
                        ? []
                        : ['关注人 等于 “自己（当前账号）”']
                      : ownerRules[kind].map((n) => (n === '或' ? n : n + ' 等于 “自己（当前账号）”'))
                  return (
                    <section className="work-group" key={kind}>
                      {selected === '全部待办' && (
                        <Fold
                          open={open}
                          toggle={() =>
                            setFolded((v) =>
                              v.includes(kind) ? v.filter((k) => k !== kind) : [...v, kind],
                            )
                          }
                        >
                          <KindIcon kind={kind} />
                          <strong>
                            {kind}({rows.length})
                          </strong>
                        </Fold>
                      )}
                      {open && (
                        <>
                          {rule.length > 0 && (
                            <div className="rule-row">
                              {rule.map((s, k) =>
                                s === '或' ? (
                                  <small key={k}>{s}</small>
                                ) : (
                                  <span className="chip ell" key={k} data-tip={s}>
                                    {s}
                                  </span>
                                ),
                              )}
                            </div>
                          )}
                          {rows.length ? (
                            <Issues
                              items={limit ? rows.slice(0, 10) : rows}
                              kind={kind}
                              home
                              singleHome={inbox && selected !== '全部待办'}
                            />
                          ) : (
                            <Empty
                              title={query ? '未找到匹配的' + kind : '暂无' + kind}
                              note={query ? '换一个关键词或清空搜索试试' : undefined}
                            >
                              {query ? (
                                <Button variant="light" small onClick={() => setSearch('')}>
                                  清空搜索
                                </Button>
                              ) : (
                                <Button
                                  small
                                  variant="link"
                                  icon={I.Plus}
                                  onClick={() => app().edit({ kind })}
                                >
                                  新建{kind}
                                </Button>
                              )}
                            </Empty>
                          )}
                          {limit && rows.length > 10 && (
                            <Button variant="link" onClick={() => setLong((list) => [...list, kind])}>
                              显示更多（{rows.length - 10} 条）
                            </Button>
                          )}
                        </>
                      )}
                    </section>
                  )
                })}
            </div>
          )}
        </section>
      )}
    </Split>
  )
}
