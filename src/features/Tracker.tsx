import { useState, useSyncExternalStore } from 'react'
import { app, useApp, useData } from '../store'
import type { ViewMode, SavedView, ViewPrefs, TrackKind, SortRule, Workspace } from '../domain/types'
import { matches, textMatch, who, verName, today, compareItems, ticketStatus } from '../domain/utils'
import { customFields } from '../domain/fields'
import { viewList } from '../domain/views'
import { saveCSV } from '../services/files'
import { Button, Confirm, Dropdown, Empty, IconButton, Popover, Search, cx } from '../components/ui'
import { RecoverSide, Split } from '../components/Shell'
import { ColumnChooser } from '../components/ColumnChooser'
import { bugCols, Issues, taskCols } from '../components/Issues'
import ChangeMatrix from './ChangeMatrix'
import { Timeline } from './Schedule'
import Batch from './Batch'
import { FilterBuilder, SortBuilder, conditionText, type Rules } from './Filters'
import { ViewTree, EditView, ArrangeViews } from './Views'
import * as I from '../icons'
const modes: ViewMode[] = ['任务列表', '工单列表', '甘特图']
const modeIcons = [I.TextColumns, I.ListChecks, I.ChartBar]
const modeColors = ['#2878ff', '#916cf5', '#ee3d94']
const commonFields = ['创建人', '创建时间', '描述', '关注人', '跟进QA', '关联任务', '责任PM']
const ganttFields = ['负责人', '状态', '计划排期', '实际运行']
const ticketFields = ['负责人', '状态', '计划排期', '实际运行', '计划工时', '实际工时']
function getHeaders(w: Workspace, kind: TrackKind, mode: ViewMode, version?: string) {
  const task = kind === '任务',
    gantt = mode === '甘特图',
    work = mode === '工单列表'
  const basic = gantt
    ? ganttFields
    : work
      ? ticketFields
      : task
        ? taskCols.slice(0, 7)
        : version
          ? [
              '状态',
              '处理结果',
              '缺陷处理人',
              '回归验证负责人',
              '优先级',
              '跟进QA',
              '关联任务',
              '所属版本',
            ]
          : bugCols
  const system = gantt
    ? basic
    : [
        ...new Set([
          ...basic,
          ...(task
            ? work
              ? ['所属任务', '优先级', '所属版本']
              : ['任务类型', ...taskCols]
            : [...bugCols, '计划排期', '实际运行']),
          ...commonFields,
        ]),
      ]
  const fields = [
    ...system.map((id) => ({ id, label: id })),
    ...(!gantt
      ? customFields(w, work ? '工单' : kind).map((f) => ({
          id: 'field_' + f.id,
          label: f.name,
          custom: true,
        }))
      : []),
  ]
  return { basic, fields }
}
function ModePicker({
  mode,
  defaultMode,
  change,
  save,
}: {
  mode: ViewMode
  defaultMode: ViewMode
  change: (m: ViewMode) => void
  save: (m: ViewMode) => void
}) {
  const [open, pop] = useState(false),
    idx = modes.indexOf(mode)
  const Icon = modeIcons[idx]
  return (
    <Popover
      open={open}
      onChange={pop}
      width={188}
      className="view-mode-pop"
      content={
        <div>
          {modes.map((m) => (
            <div key={m} className={cx('row mode-row', m === mode && 'blue')}>
              <button
                className="row grow"
                type="button"
                onClick={() => {
                  change(m)
                  pop(false)
                }}
                aria-pressed={mode === m}
              >
                {m}
                {mode === m && <I.Check size={16} />}
              </button>
              <button
                className="mode-default"
                type="button"
                aria-label={m + (m === defaultMode ? '当前默认' : '设为默认')}
                disabled={m === defaultMode}
                onClick={() => {
                  save(m)
                  pop(false)
                }}
              >
                {m === defaultMode ? '当前默认' : '设为默认'}
              </button>
            </div>
          ))}
        </div>
      }
    >
      <Button variant="text">
        <Icon color={modeColors[idx]} size={16} />
        {mode}
        <I.CaretDown size={12} weight="fill" />
      </Button>
    </Popover>
  )
}
function viewOptions(v: ViewPrefs): ViewPrefs {
  return {
    query: v.query,
    conditions: v.conditions,
    match: v.match,
    workConditions: v.workConditions || [],
    workMatch: v.workMatch || 'all',
    order: v.order || [],
    mode: v.mode || '任务列表',
    expand: v.expand ?? true,
    headers: v.headers || {},
  }
}
const compactVersion = () => window.innerWidth <= 1200
function subscribeWidth(changed: () => void) {
  window.addEventListener('resize', changed)
  return () => window.removeEventListener('resize', changed)
}
function preferencesKey(kind: TrackKind, version: string | undefined, id: string) {
  return (kind === '任务' ? 'task_' : 'bug_') + (version ? version + '_' : '') + id
}
export function Tracker({ kind, version }: { kind: TrackKind; version?: string }) {
  const w = useData(),
    sub = useApp((s) => s.route.sub)
  const [local, switchTo] = useState('all')
  const narrow = useSyncExternalStore(subscribeWidth, compactVersion, () => false)
  const [docked, dock] = useState(true)
  const [overlay, reveal] = useState(false)
  const side = narrow ? overlay : docked
  const show = narrow ? reveal : dock
  const views = viewList(w, kind)
  const active = views.find((v) => v.id === (version ? local : sub)) || views[version ? 0 : 1]
  const key = preferencesKey(kind, version, active.id)
  const custom = w.views.some((v) => v.id === active.id)
  const prefs = viewOptions(((!custom || version) && w.viewPreferences?.[key]) || active)
  return (
    <List
      key={key + JSON.stringify({ ...prefs, mode: undefined })}
      kind={kind}
      views={views}
      active={active}
      version={version}
      side={side}
      show={show}
      prefs={prefs}
      prefKey={key}
      custom={custom}
      go={(id) => {
        if (version) {
          switchTo(id)
          reveal(false)
        } else app().go(kind, { sub: id })
      }}
    />
  )
}
type ListProps = {
  kind: TrackKind
  views: SavedView[]
  active: SavedView
  version?: string
  side: boolean
  show: (visible: boolean) => void
  prefs: ViewPrefs
  prefKey: string
  custom: boolean
  go: (id: string) => void
}
function List({ kind, views, active, version, side, show, prefs, prefKey, custom, go }: ListProps) {
  const w = useData()
  const [draft, write] = useState(prefs)
  const [filter, toggleFilter] = useState(false),
    [sorting, sort] = useState(false),
    [chooser, choose] = useState(false)
  const [save, setSave] = useState<SavedView>(),
    [remove, setRemove] = useState<SavedView>(),
    [arranging, arrange] = useState(false)
  const [matrix, openMatrix] = useState(false)
  const [selected, select] = useState<string[]>([]),
    [dismissed, dismiss] = useState(false)
  const [mode, setMode] = useState<ViewMode>(prefs.mode || '任务列表')
  const task = kind === '任务',
    work = mode === '工单列表',
    gantt = mode === '甘特图'
  const {
    query,
    conditions,
    match,
    workConditions = [],
    workMatch,
    order = [],
    expand,
    headers = {},
  } = draft
  const { basic, fields } = getHeaders(w, kind, mode, version)
  const ordered = (headers[mode] || basic).filter((key) => fields.some((v) => v.id === key))
  const changed = JSON.stringify(draft) !== JSON.stringify(prefs)
  const inScope = w.items.filter(
    (i) => i.kind === kind && (!version || i.version === (version === 'pending' ? '' : version)),
  )
  const filtered = inScope.filter((i) => textMatch(i, query) && matches(w, i, conditions, match))
  const allowed = new Set(
    filtered.flatMap((i) =>
      i.tickets
        .filter((t) => !work || matches(w, i, workConditions, workMatch, t))
        .map((t) => i.id + ':' + t.id),
    ),
  )
  const items = work
    ? filtered.filter((i) => i.tickets.some((t) => allowed.has(i.id + ':' + t.id)))
    : filtered
  if (order.length) items.sort((a, b) => compareItems(w, a, b, order))
  const chosen = items.filter((i) => selected.includes(i.id))
  const changes = (patch: Partial<ViewPrefs>) => {
    write({ ...draft, ...patch })
    dismiss(false)
    select([])
  }
  function apply(r: Rules) {
    changes(r)
    toggleFilter(false)
  }
  function saveSort(order: SortRule[]) {
    sort(false)
    changes({ order })
  }
  function reset() {
    write(prefs)
    setMode(prefs.mode || '任务列表')
    dismiss(false)
    select([])
  }
  const closeSide = () => {
    useApp.setState({ mobileSide: false })
    if (version && compactVersion()) show(false)
  }
  function create() {
    closeSide()
    setSave({ ...draft, mode, kind, scope: '个人', id: '', name: '' })
  }
  async function persist(value: ViewPrefs = draft, caption = '当前视图已保存', keepEdits = false) {
    const result = await app().send(
      custom && !version
        ? { type: 'view', value: { ...active, ...value } }
        : { type: 'savePreferences', value, key: prefKey },
      caption,
    )
    if (result) {
      dismiss(false)
      write((prev) => (keepEdits ? { ...prev, mode: value.mode } : value))
    }
  }
  function download() {
    const valid = chosen.length ? chosen : items
    const data = valid.flatMap((i) =>
      work
        ? i.tickets
            .filter((t) => allowed.has(i.id + ':' + t.id))
            .map((t) => [
              t.id,
              t.name,
              who(w, t.owner),
              ticketStatus(i, t),
              i.priority,
              verName(w, i.version),
              t.unscheduled ? '' : t.start,
              t.unscheduled ? '' : t.end,
              String(t.planned),
              String(t.actual),
              i.title,
            ])
        : [
            [
              i.id,
              i.title,
              who(w, i.owner),
              i.status,
              i.priority,
              verName(w, i.version),
              i.unscheduled ? '' : i.start,
              i.unscheduled ? '' : i.end,
              String(i.planned),
              String(i.actual),
            ],
          ],
    )
    saveCSV(
      [
        [
          '编号',
          '名称',
          '负责人',
          '状态',
          '优先级',
          '所属版本',
          '计划开始',
          '计划结束',
          '计划工时',
          '实际工时',
          ...(work ? ['所属任务'] : []),
        ],
        ...data,
      ],
      (work ? '工单' : kind) + '-' + today(),
    )
    app().notify('已生成 ' + data.length + ' 条数据的 CSV')
  }
  const count = conditions.length + (work ? workConditions.length : 0)
  const enabled =
    count > 0 &&
    (JSON.stringify(prefs.conditions) !== JSON.stringify(conditions) ||
      (work && workConditions.length > 0) ||
      !!version)
  const cols = (
    <Button
      variant="text"
      className={cx('col-toggle', headers[mode] && 'blue')}
      onClick={() => choose(true)}
    >
      <I.Columns weight="fill" size={16} />
      <span>·{ordered.length}</span>自定义列
    </Button>
  )
  const sortMenu = (
    <Popover
      width="max-content"
      className="query-panel"
      open={sorting}
      onChange={sort}
      align="center"
      content={<SortBuilder kind={kind} value={order} apply={saveSort} close={() => sort(false)} />}
    >
      <Button variant="text" icon={I.SortDescending} className={order.length ? 'blue' : ''}>
        排序{order.length > 0 ? ' · ' + order.length : ''}
      </Button>
    </Popover>
  )
  const openNew = () =>
    app().edit({ kind, pickType: kind === '任务', version: version === 'pending' ? '' : version })
  const sidebar = (
    <ViewTree
      kind={kind}
      views={views}
      active={active}
      change={go}
      create={() => {
        closeSide()
        setSave({ ...draft, mode, kind, scope: '公共', id: '', name: '' })
      }}
      collapse={version ? () => show(false) : undefined}
      duplicate={(v) => {
        closeSide()
        const options =
          v.id === active.id
            ? { ...draft, mode }
            : viewOptions(w.viewPreferences?.[preferencesKey(kind, version, v.id)] || v)
        setSave({ ...v, ...options, id: '', name: v.name.slice(0, 12) + ' 副本' })
      }}
      edit={(v) => {
        closeSide()
        setSave(v)
      }}
      remove={(v) => {
        closeSide()
        setRemove(v)
      }}
      arrange={() => {
        closeSide()
        arrange(true)
      }}
    />
  )
  const content = (
    <div className={cx('tracker', version ? 'embedded-list' : 'panel content-panel')}>
      {changed && !dismissed && (
        <div className="view-change row">
          <I.Info weight="fill" size={19} color="var(--blue)" />
          <span className="ell">
            当前视图存在本地变更{active.scope === '公共' ? '，保存将对所有浏览者可见' : ''}
          </span>
          <Button variant="link" onClick={() => persist()}>
            保存
          </Button>
          <Button variant="link" onClick={reset}>
            重置
          </Button>
          <Button variant="link" onClick={create}>
            另存为
          </Button>
          <IconButton label="关闭变更提示" icon={I.X} small onClick={() => dismiss(true)} />
        </div>
      )}
      <div className={cx('row list-header', version && 'embedded-header')}>
        {version ? (
          !side && <IconButton label="显示视图列表" icon={I.TextIndent} onClick={() => show(true)} />
        ) : (
          <RecoverSide />
        )}
        <h1 className="row">
          <span className="view-icon">
            <I.TextColumns size={16} weight="fill" />
          </span>
          <span className="ell" data-tip={active.name}>
            {active.name}
          </span>
        </h1>
        <span className="vline" />
        <Search value={query} set={(query) => changes({ query })} />
        <Popover
          width="max-content"
          className="query-panel"
          open={filter}
          onChange={toggleFilter}
          align="end"
          content={
            <FilterBuilder
              rules={draft}
              kind={kind}
              work={work}
              onApply={apply}
              onClose={() => toggleFilter(false)}
            />
          }
        >
          <Button variant="text" className={cx('filter-open', (enabled || filter) && 'blue')}>
            <I.Funnel weight="fill" size={16} />
            {enabled ? '·' + count + ' ' : ''}筛选
          </Button>
        </Popover>
        {!task && cols}
        {!task && !version && sortMenu}
        <span className="vline" />
        <span className="list-count muted ell" aria-live="polite">
          共 {items.length} 条{kind}数据{task && '，' + allowed.size + ' 条工单数据'}
        </span>
        <div className="push row list-new">
          <Dropdown
            align="end"
            items={[
              { label: '另存为视图', icon: I.FilePlus, onClick: create },
              custom && { label: '编辑视图', icon: I.NotePencil, onClick: () => setSave(active) },
              { label: '保存当前视图', icon: I.Check, onClick: () => persist() },
              { label: '自定义列', icon: I.Columns, onClick: () => choose(true) },
              !work &&
                !gantt && {
                  label: chosen.length ? '取消选择' : '批量选择',
                  icon: I.ListChecks,
                  disabled: !items.length,
                  onClick: () => select(chosen.length ? [] : [items[0].id]),
                },
              !work &&
                !gantt && {
                  label: '批量变更',
                  icon: I.Columns,
                  disabled: !items.length,
                  onClick: () => openMatrix(true),
                },
              {
                label: chosen.length ? '导出选中项' : '导出筛选结果',
                icon: I.FileCsv,
                disabled: !items.length,
                onClick: download,
              },
              { label: '重置当前视图', icon: I.ArrowCounterClockwise, onClick: reset },
            ]}
          >
            <IconButton variant="plain" label="更多列表操作" icon={I.DotsThree} size={20} />
          </Dropdown>
          <Button variant="primary" onClick={openNew}>
            新建{kind}
          </Button>
        </div>
      </div>
      {version && (!!conditions.length || !!order.length) && (
        <div className="rule-row active-filters">
          {order.map((rule, i) => (
            <button className="chip" key={i} onClick={() => saveSort(order.filter((_, k) => k !== i))}>
              {rule.field} {rule.direction === 'asc' ? '正序' : '倒序'} <I.X />
            </button>
          ))}
          {conditions.map((c, j) => (
            <button
              className="chip ell"
              data-tip={conditionText(w, c)}
              onClick={() => changes({ conditions: conditions.filter((_, k) => j !== k) })}
              key={j}
            >
              {conditionText(w, c)}
              <I.X />
            </button>
          ))}
        </div>
      )}
      {task && (
        <div className="row track-tools">
          <ModePicker
            mode={mode}
            defaultMode={prefs.mode || '任务列表'}
            change={(m) => {
              setMode(m)
              select([])
            }}
            save={(m) => {
              setMode(m)
              void persist({ ...prefs, mode: m }, '已将' + m + '设为默认', true)
            }}
          />
          <span className="vline" />
          {cols}
          {!work && sortMenu}
          <Dropdown
            items={['默认展开', '默认收起'].map((label, i) => ({
              label,
              active: !!expand === !i,
              onClick: () => changes({ expand: !i }),
            }))}
          >
            <Button variant="text" icon={expand ? I.CornersOut : I.CornersIn}>
              {expand ? '默认展开' : '默认收起'}
            </Button>
          </Dropdown>
        </div>
      )}
      <div className={cx('list-content', !task && 'bugs-content', gantt && 'gantt-content')}>
        {gantt && items.length ? (
          <Timeline
            items={items}
            grouped={false}
            key={'gantt' + expand}
            expand={expand}
            headers={ordered}
            showActual
          />
        ) : (
          <Issues
            key={mode + String(expand)}
            items={items}
            kind={kind}
            work={work}
            allowed={allowed}
            headers={ordered}
            selection={work ? undefined : { ids: chosen.map((i) => i.id), set: select }}
            expanded={expand}
            versionTickets={!!version}
            empty={
              <Empty title={'没有符合条件的' + kind} note="试试清除关键词或调整筛选条件">
                <Button
                  small
                  onClick={() =>
                    changes({ query: '', match: 'all', conditions: [], workConditions: [] })
                  }
                >
                  清空筛选
                </Button>
              </Empty>
            }
          />
        )}
      </div>
      {version && (
        <footer className="version-totals" aria-label={'版本' + kind + '总量统计'}>
          <span className="ell">
            {verName(w, version)} 版本{kind}总量统计
          </span>
          {(task ? ['待启动', '进行中', '已完成'] : ['打开', '缺陷处理中', '回归验证中', '关闭']).map(
            (state) => (
              <span key={state}>
                <span className="muted">{state === '待启动' ? '未开始' : state}</span>{' '}
                {inScope.filter((i) => i.status === state).length}
              </span>
            ),
          )}
          <span>
            <span className="muted">总数</span> {inScope.length}
          </span>
        </footer>
      )}
      {matrix && (
        <ChangeMatrix
          rows={chosen.length ? chosen : items}
          close={() => openMatrix(false)}
          applied={() => select([])}
        />
      )}
      {!!chosen.length && (
        <Batch matrix={() => openMatrix(true)} rows={chosen} clear={() => select([])} />
      )}
    </div>
  )
  return (
    <>
      {version ? (
        <div className="version-planner">
          {side && (
            <>
              <button
                type="button"
                aria-label="隐藏视图列表"
                className="view-shade"
                onClick={() => show(false)}
              />
              <aside className="local-tree">{sidebar}</aside>
            </>
          )}
          {content}
        </div>
      ) : (
        <Split sidebar={sidebar}>{content}</Split>
      )}
      {chooser && (
        <ColumnChooser
          locked={['编号', work ? '工单名称' : kind + '名称']}
          fields={fields}
          value={ordered}
          onClose={() => choose(false)}
          onApply={(ids) => {
            choose(false)
            changes({ headers: { ...headers, [mode]: ids } })
          }}
        />
      )}
      {save && <EditView view={save} onClose={() => setSave(undefined)} onChange={go} />}
      {arranging && <ArrangeViews kind={kind} onClose={() => arrange(false)} />}
      {remove && (
        <Confirm
          title="删除视图"
          label="删除"
          danger
          onClose={() => setRemove(undefined)}
          onConfirm={async () => {
            if (await app().send({ type: 'view', value: remove, remove: true }, '视图已删除')) {
              if (active.id === remove.id) go('open')
              setRemove(undefined)
            }
          }}
        >
          确定删除「{remove.name}」吗？原有{kind}数据将保留。
        </Confirm>
      )}
    </>
  )
}
