import { useState } from 'react'
import { app, useApp, useData } from '../store'
import { me, type Version } from '../domain/types'
import { addDays, dateStr, ended, today } from '../domain/utils'
import {
  Button,
  Confirm,
  cx,
  DateRange,
  Field,
  Fold,
  IconButton,
  Input,
  Modal,
  MemberSelect,
  Popover,
  Select,
  Status,
  Tabs,
} from '../components/ui'
import { RecoverSide, SideTitle, Split } from '../components/Shell'
import { Activity } from '../components/Activity'
import Overview from './Overview'
import { Tracker } from './Tracker'
import * as I from '../icons'
const tabs = ['概览', '任务', '缺陷', '范围变更记录'] as const
type Tab = (typeof tabs)[number]
function VersionSide({ id, go, create }: { id: string; go: (id: string) => void; create: () => void }) {
  const w = useData()
  const [filter, set] = useState(
    w.versions.find((x) => x.id === id)?.status === '已完成' ? '所有版本' : '未完成版本',
  )
  const [folded, collapse] = useState<string[]>([])
  const groups = [...new Set(w.versions.map((v) => v.milestone))]
  const unplanned = w.items.filter((i) => !i.version && (i.kind === '任务' || i.kind === '缺陷')).length
  return (
    <>
      <SideTitle
        title="版本列表"
        action={<IconButton label="新建版本" icon={I.Plus} onClick={create} />}
      />
      <div className="versions-tree with-scroll">
        <button
          className={cx('row backlog', id === 'pending' && 'active')}
          onClick={() => go('pending')}
        >
          <I.Clock weight="fill" size={17} />
          待规划<span className="muted">({unplanned})</span>
        </button>
        {groups.map((label) => {
          const open = !folded.includes(label)
          const members = w.versions.filter(
            (v) =>
              v.milestone === label && (v.id === id || filter === '所有版本' || v.status !== '已完成'),
          )
          if (!members.length) return null
          return (
            <div key={label} className="milestone-group">
              <Fold
                open={open}
                toggle={() => collapse(open ? [...folded, label] : folded.filter((x) => x !== label))}
              >
                <I.Trophy size={17} weight="fill" color="#fd8b03" />
                <span className="ell" title={label}>
                  {label}
                </span>
              </Fold>
              {open &&
                members.map((v) => {
                  const rows = w.items.filter((i) => i.kind === '任务' && i.version === v.id)
                  const count = rows.filter(ended).length
                  return (
                    <button
                      className={cx('version-row col', id === v.id && 'active')}
                      key={v.id}
                      title={v.name}
                      onClick={() => go(v.id)}
                    >
                      <span className="row g4">
                        <I.Tag weight="fill" color="var(--blue)" size={16} />
                        <span className="ell grow">{v.name}</span>
                        <Status value={v.status} />
                      </span>
                      <small className="muted row g4">
                        {(v.lockIn || v.lockOut) && <I.LockSimple weight="fill" size={11} />}
                        {dateStr(v.start)}-{dateStr(v.end)}
                      </small>
                      <small className="row g4 muted">
                        <progress
                          max={rows.length || 1}
                          value={count}
                          aria-label={v.name + '任务完成数'}
                        />
                        {count}/{rows.length}
                      </small>
                    </button>
                  )
                })}
            </div>
          )
        })}
      </div>
      <div className="center sidebar-tabs">
        <Tabs kind="small" value={filter} set={set} items={['未完成版本', '所有版本']} />
      </div>
    </>
  )
}
type VersionEvent = 'lockIn' | 'lockOut' | '完成' | '封版' | '启动'
export default function Versions() {
  const w = useData(),
    route = useApp((s) => s.route)
  const v =
    route.v === 'pending'
      ? undefined
      : w.versions.find((x) => x.id === route.v) ||
        w.versions.find((x) => x.status === '进行中') ||
        w.versions[0]
  const id = v?.id || 'pending'
  const [edit, set] = useState<Version | 'create'>(),
    [action, ask] = useState<VersionEvent>()
  const items = v ? tabs : (['任务', '缺陷'] as const)
  const section = items.find((s) => s === route.sub) || items[0]
  const go = (sub: Tab) => app().go('版本', { v: id, sub })
  const open = (next: string) => app().go('版本', { v: next })
  const logs = w.logs.filter((l) => l.action === 'scope' && (l.from === id || l.to === id))
  const tasks = w.items.filter((i) => i.kind === '任务' && i.version === id)
  const unfinished = tasks.filter((i) => !ended(i)).length
  const complete = v?.status === '已完成'
  const locks = (['lockIn', 'lockOut'] as const).map((k, j) => {
    const label = (v?.[k] ? '解锁' : '锁定') + (j ? '移出' : '移入')
    return (
      <Button
        key={k}
        small
        icon={v?.[k] ? I.LockSimpleOpen : I.LockSimple}
        disabled={complete}
        onClick={() => ask(k)}
      >
        {label}
      </Button>
    )
  })
  async function persist() {
    if (!v || !action) return
    const value = { ...v }
    if (action === '完成') value.status = '已完成'
    else if (action === '启动') value.status = '进行中'
    else if (action !== '封版') value[action] = !v[action]
    if (await app().send({ type: 'version', value, seal: action === '封版' }, '版本已更新'))
      ask(undefined)
  }
  return (
    <Split
      narrow
      className="version-page"
      sidebar={
        <VersionSide
          id={id}
          go={open}
          create={() => {
            useApp.setState({ mobileSide: false })
            set('create')
          }}
        />
      }
    >
      <div className="panel content-panel version-panel">
        <div className="version-bar row">
          <RecoverSide />
          <strong className="ell" title={v?.name}>
            {v?.name || '待规划'}
          </strong>
          {v && (
            <>
              <IconButton small label="编辑版本" icon={I.PencilSimpleLine} onClick={() => set(v)} />
              <span className="vline" />
              {locks}
            </>
          )}
          <Tabs items={items} value={section} set={go} label="版本栏目" />
          <div className="push version-actions row">
            <Popover
              align="end"
              width={280}
              content={
                <div className="col">
                  <strong>版本说明</strong>
                  <p className="secondary">
                    {v
                      ? '锁定移入和移出可独立控制。封版会记录任务快照，版本完成后范围保持锁定。'
                      : '这里汇总了还没有安排版本的任务和缺陷。'}
                  </p>
                </div>
              }
            >
              <IconButton icon={I.Info} label="版本说明" small />
            </Popover>
            <IconButton icon={I.FilePlus} label="新增版本" small onClick={() => set('create')} />
          </div>
        </div>
        {section === '概览' && v ? (
          <Overview
            version={v}
            seal={() => ask('封版')}
            go={go}
            finish={() => ask(v.status === '未开始' ? '启动' : '完成')}
          />
        ) : section === '范围变更记录' ? (
          <div className="scope-page with-scroll">
            <h3>范围变更记录</h3>
            <Activity logs={logs} showItem />
          </div>
        ) : (
          <Tracker version={id} kind={section === '缺陷' ? '缺陷' : '任务'} />
        )}
      </div>
      {edit && (
        <VersionEditor
          initial={edit === 'create' ? undefined : edit}
          close={() => set(undefined)}
          open={open}
        />
      )}
      {v && action && (
        <Confirm
          title={
            action === 'lockIn' || action === 'lockOut'
              ? (v[action] ? '解锁' : '锁定') + '任务' + (action === 'lockIn' ? '移入' : '移出')
              : action === '封版'
                ? '确认封版'
                : action + '版本'
          }
          label="确定"
          onClose={() => ask(undefined)}
          onConfirm={persist}
        >
          {action === '启动'
            ? '确认启动「' + v.name + '」吗？'
            : action === '完成'
              ? '当前仍有 ' +
                unfinished +
                ' 项未完成任务。完成后将锁定版本范围，保留任务的实时进度和封版记录。'
              : action === '封版'
                ? '记录当前 ' +
                  tasks.length +
                  ' 项任务的完成与逾期情况，并锁定任务移入和移出。后续变更不会覆盖这份快照。'
                : '这将' +
                  (v[action] ? '允许' : '限制') +
                  '任务和缺陷' +
                  (action === 'lockIn' ? '移入' : '移出') +
                  '「' +
                  v.name +
                  '」。'}
        </Confirm>
      )}
    </Split>
  )
}
function VersionEditor({
  initial,
  close,
  open,
}: {
  initial?: Version
  close: () => void
  open: (id: string) => void
}) {
  const w = useData(),
    pending = useApp((s) => s.pending)
  const branches = [
    ...new Set(
      w.configs.filter((f) => f.category === '版本模版配置' && f.active).flatMap((f) => f.options),
    ),
  ]
  const [v, change] = useState<Version>(
    initial || {
      id: '',
      name: '',
      milestone: w.versions[0]?.milestone || '项目迭代',
      start: today(),
      end: addDays(13),
      freeze: addDays(11),
      branch: branches[0] || 'Weekly',
      owner: me,
      description: '',
      lockIn: false,
      lockOut: false,
      status: '未开始',
    },
  )
  const [submitted, submit] = useState(false)
  const update = (p: Partial<Version>) => change({ ...v, ...p })
  const invalid = !v.name.trim()
    ? '请填写版本名称'
    : !v.milestone.trim()
      ? '请填写关联里程碑'
      : !v.branch.trim()
        ? '请填写提交分支'
        : !v.start || !v.freeze || !v.end || v.freeze < v.start || v.freeze > v.end
          ? '封版时间须在计划周期内'
          : ''
  async function save() {
    submit(true)
    if (invalid) return
    const r = await app().send(
      {
        type: 'version',
        value: { ...v, name: v.name.trim(), milestone: v.milestone.trim(), branch: v.branch.trim() },
      },
      '版本已保存',
    )
    if (r?.created) {
      open(r.created)
      close()
    }
  }
  return (
    <Modal
      title={initial ? '编辑版本' : '新建版本'}
      width={572}
      onClose={close}
      footer={
        <>
          <Button onClick={close}>取消</Button>
          <Button variant="primary" busy={pending} onClick={save}>
            保存
          </Button>
        </>
      }
    >
      <div className="dialog-body col g16">
        <Field label="版本名称" required>
          <Input
            aria-label="版本名称"
            data-autofocus
            maxLength={40}
            value={v.name}
            placeholder="请输入"
            onChange={(e) => update({ name: e.target.value })}
          />
        </Field>
        <Field label="关联里程碑" required>
          <Input
            list="milestones"
            aria-label="关联里程碑"
            maxLength={40}
            value={v.milestone}
            onChange={(e) => update({ milestone: e.target.value })}
          />
          <datalist id="milestones">
            {[...new Set(w.versions.map((x) => x.milestone))].map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
        </Field>
        <div className="row">
          <Field className="grow" label="版本负责人" required>
            <MemberSelect label="版本负责人" value={v.owner} onChange={(owner) => update({ owner })} />
          </Field>
          <Field className="grow" label="版本状态">
            <Select
              label="版本状态"
              value={v.status}
              onChange={(status) => update({ status })}
              options={v.status === '已完成' ? ['已完成'] : ['未开始', '进行中']}
              disabled={v.status === '已完成'}
            />
          </Field>
        </div>
        <Field label="计划周期" required>
          <DateRange
            start={v.start}
            end={v.end}
            set={(start, end) => update({ start, end })}
            label="计划周期"
          />
        </Field>
        <div className="row">
          <Field label="计划封版时间" required className="grow">
            <Input
              type="date"
              aria-label="计划封版时间"
              value={v.freeze}
              onChange={(e) => update({ freeze: e.target.value })}
            />
          </Field>
          <Field label="提交分支" required className="grow">
            <Input
              list="branches"
              aria-label="提交分支"
              maxLength={30}
              value={v.branch}
              onChange={(e) => update({ branch: e.target.value })}
            />
            <datalist id="branches">
              {branches.map((x) => (
                <option key={x} value={x} />
              ))}
            </datalist>
          </Field>
        </div>
        <Field label="版本描述">
          <textarea
            aria-label="版本描述"
            maxLength={1000}
            value={v.description}
            onChange={(e) => update({ description: e.target.value })}
          />
        </Field>
        {invalid && submitted && (
          <div className="form-alert" role="alert">
            {invalid}
          </div>
        )}
      </div>
    </Modal>
  )
}
