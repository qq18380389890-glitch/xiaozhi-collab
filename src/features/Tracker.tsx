import { useState } from 'react'
import { app, useApp, useData } from '../store'
import type { Issue, ViewMode, SavedView } from '../domain/types'
import { matches, textMatch, who, verName, today } from '../domain/utils'
import { saveCSV } from '../services/files'
import {
  Button,
  Check,
  Confirm,
  Dropdown,
  Empty,
  Fold,
  IconButton,
  Popover,
  Search,
  cx,
} from '../components/ui'
import { RecoverSide, SideTitle, Split } from '../components/Shell'
import { bugCols, Issues, taskCols } from '../components/Issues'
import { Timeline } from './Schedule'
import Batch from './Batch'
import { FilterBuilder, EditView, conditionText, presets, type Rules } from './Filters'
import * as I from '../icons'
type TrackKind = '任务' | '缺陷'
const modes: ViewMode[] = ['任务列表', '工单列表', '甘特图']
const orders = ['默认顺序', '优先级从高到低', '截止日期从近到远', '创建时间从新到旧', '实际工时从多到少']
const compare = [
  undefined,
  (a: Issue, b: Issue) => a.priority.localeCompare(b.priority),
  (a: Issue, b: Issue) => a.end.localeCompare(b.end),
  (a: Issue, b: Issue) => b.created.localeCompare(a.created),
  (a: Issue, b: Issue) => b.actual - a.actual,
]
function ViewTree({
  views,
  active,
  change,
  create,
  remove,
}: {
  views: SavedView[]
  active: SavedView
  change: (id: string) => void
  create: () => void
  remove: (v: SavedView) => void
}) {
  const [opened, expand] = useState(() => [
    'NZ 视图',
    '公共',
    '个人',
    ...(['assets', 'critical'].includes(active.id) ? ['美术视图'] : []),
  ])
  const custom = useData().views.filter((x) => x.kind === active.kind)
  function toggle(label: string) {
    expand(opened.includes(label) ? opened.filter((s) => s !== label) : [...opened, label])
  }
  function leaf(v: SavedView) {
    return (
      <div key={v.id} className={cx('view-leaf row', active.id === v.id && 'active')}>
        <button
          className="row grow"
          aria-current={active.id === v.id ? 'page' : undefined}
          onClick={() => change(v.id)}
        >
          <I.TextColumns size={15} />
          <span className="ell">{v.name}</span>
        </button>
        {custom.includes(v) && (
          <IconButton icon={I.Trash} label={'删除视图 ' + v.name} onClick={() => remove(v)} small />
        )}
      </div>
    )
  }
  function folder(label: string, items: SavedView[]) {
    const open = opened.includes(label)
    return (
      <div className="view-folder">
        <Fold open={open} toggle={() => toggle(label)}>
          <I.Folder weight="fill" size={16} />
          {label}
        </Fold>
        {open && items.map(leaf)}
      </div>
    )
  }
  const hasFolders = ['scenes', 'lighting', 'assets', 'critical']
  return (
    <>
      <SideTitle
        title="视图列表"
        action={<IconButton label="新建视图" icon={I.Plus} size={18} onClick={create} />}
      />
      <div className="tree-list">
        {['公共', '个人'].map((scope) => (
          <div className="tree-group" key={scope}>
            <div className="tree-label row">
              <button
                className="grow"
                aria-expanded={opened.includes(scope)}
                onClick={() => toggle(scope)}
              >
                {scope}
              </button>
              <IconButton
                label={scope + '视图选项'}
                icon={opened.includes(scope) ? I.DotsThree : I.CaretRight}
                size={18}
                onClick={() => toggle(scope)}
              />
            </div>
            {opened.includes(scope) && (
              <>
                {views.filter((v) => v.scope === scope && !hasFolders.includes(v.id)).map(leaf)}
                {scope === '公共' && (
                  <>
                    {folder(
                      'NZ 视图',
                      views.filter((v) => ['scenes', 'lighting'].includes(v.id)),
                    )}
                    {folder(
                      '美术视图',
                      views.filter((v) => ['assets', 'critical'].includes(v.id)),
                    )}
                  </>
                )}
              </>
            )}
          </div>
        ))}
      </div>
    </>
  )
}
export function Tracker({ kind, version }: { kind: TrackKind; version?: string }) {
  const w = useData(),
    sub = useApp((s) => s.route.sub)
  const views = [...presets(kind), ...w.views.filter((v) => v.kind === kind)]
  const active = views.find((v) => v.id === (version ? 'all' : sub)) || views[1]
  return (
    <List
      key={kind + active.id + (version || '') + JSON.stringify(active)}
      kind={kind}
      views={views}
      active={active}
      version={version}
    />
  )
}
function List({
  kind,
  views,
  active,
  version,
}: {
  kind: TrackKind
  views: SavedView[]
  active: SavedView
  version?: string
}) {
  const w = useData()
  const [query, setQuery] = useState(active.query),
    [rules, setRules] = useState<Rules>({ conditions: active.conditions, match: active.match })
  const [filter, toggleFilter] = useState(false),
    [mode, setMode] = useState<ViewMode>('任务列表')
  const [save, setSave] = useState<SavedView>(),
    [remove, setRemove] = useState<SavedView>()
  const [hidden, hide] = useState<string[]>([]),
    [expanded, expand] = useState(false),
    [order, sort] = useState(0),
    [selected, select] = useState<string[]>([])
  const task = kind === '任务',
    work = mode === '工单列表',
    gantt = mode === '甘特图'
  const cols = task ? taskCols : bugCols
  const items = w.items.filter(
    (i) =>
      i.kind === kind &&
      (!version || i.version === (version === 'pending' ? '' : version)) &&
      textMatch(i, query) &&
      matches(w, i, rules.conditions, rules.match),
  )
  if (order) items.sort(compare[order])
  const chosen = items.filter((i) => selected.includes(i.id))
  const showRules =
    JSON.stringify(active.conditions) !== JSON.stringify(rules.conditions) ||
    rules.match !== active.match
  function go(id: string) {
    app().go(kind, { sub: id })
    setRules({ conditions: active.conditions, match: active.match })
    setQuery(active.query)
    select([])
  }
  function apply(r: Rules) {
    setRules(r)
    toggleFilter(false)
    select([])
  }
  function saveView(r: Rules, replace = false) {
    toggleFilter(false)
    useApp.setState({ mobileSide: false })
    setSave({ ...active, ...r, query, ...(replace ? {} : { scope: '个人', id: '', name: '' }) })
  }
  function download() {
    const valid = chosen.length ? chosen : items
    const data = valid.flatMap((i) =>
      work
        ? i.tickets.map((t) => [
            t.id,
            t.name,
            who(w, t.owner),
            t.finished ? '已完成' : t.began ? '进行中' : '待启动',
            i.priority,
            verName(w, i.version),
            t.start,
            t.end,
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
              i.start,
              i.end,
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
  const columns = (
    <Popover
      width={215}
      content={
        <div className="col g12">
          <div className="between">
            <strong>自定义列</strong>
            <Button small variant="link" onClick={() => hide([])}>
              恢复默认
            </Button>
          </div>
          {cols
            .filter((c) => !work || c !== '当前工单')
            .map((c) => (
              <Check
                checked={!hidden.includes(c)}
                key={c}
                onChange={(on) => hide(on ? hidden.filter((x) => x !== c) : [...hidden, c])}
              >
                {c}
              </Check>
            ))}
        </div>
      }
    >
      <Button variant="text" icon={I.Columns} className="col-toggle">
        自定义列{hidden.length > 0 && ' · ' + (cols.length - hidden.length)}
      </Button>
    </Popover>
  )
  const sortMenu = (
    <Dropdown
      items={orders.map((label, id) => ({ label, onClick: () => sort(id), active: order === id }))}
    >
      <Button variant="text" icon={I.SortDescending} className={order ? 'blue' : ''}>
        排序
      </Button>
    </Dropdown>
  )
  const enabled = rules.conditions.length > 0
  const controls = (
    <>
      <div className={cx('row list-header', version && 'embedded-header')}>
        {!version && (
          <>
            <RecoverSide />
            <h1 className="row">
              <span className="view-icon">
                <I.TextColumns size={16} weight="fill" />
              </span>
              <span className="ell">{active.name}</span>
            </h1>
            <span className="vline" />
          </>
        )}
        <Search
          value={query}
          set={(q) => {
            setQuery(q)
            select([])
          }}
        />
        <Popover
          width={520}
          open={filter}
          onChange={toggleFilter}
          content={
            <FilterBuilder
              rules={rules}
              kind={kind}
              onApply={apply}
              onSave={version ? undefined : saveView}
            />
          }
        >
          <Button variant="text" className={cx('filter-open', showRules && enabled && 'blue')}>
            <I.Funnel weight="fill" size={16} />
            筛选{showRules && enabled && ' (' + rules.conditions.length + ')'}
          </Button>
        </Popover>
        {!task && columns}
        {!task && sortMenu}
        <span className="vline" />
        <span className="list-count muted ell" aria-live="polite">
          共 {items.length} 条{kind}数据
          {task && '，' + items.reduce((n, i) => n + i.tickets.length, 0) + ' 条工单数据'}
        </span>
        <div className="push row list-new">
          <Dropdown
            align="end"
            items={[
              !version && { label: '另存为视图', icon: I.FilePlus, onClick: () => saveView(rules) },
              !version &&
                w.views.includes(active) && {
                  label: '更新当前视图',
                  icon: I.NotePencil,
                  onClick: () => saveView(rules, true),
                },
              {
                label: chosen.length ? '导出选中项' : '导出筛选结果',
                icon: I.FileCsv,
                disabled: !items.length,
                onClick: download,
              },
              {
                label: '重置当前视图',
                icon: I.ArrowCounterClockwise,
                onClick: () => {
                  apply({ conditions: active.conditions, match: active.match })
                  setQuery(active.query)
                  hide([])
                  sort(0)
                  expand(false)
                },
              },
            ]}
          >
            <IconButton variant="plain" label="更多列表操作" icon={I.DotsThree} size={20} />
          </Dropdown>
          <Button
            variant="primary"
            onClick={() => app().edit({ kind, version: version === 'pending' ? '' : version })}
          >
            新建{kind}
          </Button>
        </div>
      </div>
      {(showRules || !!order) && (
        <div className="rule-row active-filters">
          {order > 0 && (
            <button className="chip" onClick={() => sort(0)}>
              {orders[order]} <I.X />
            </button>
          )}
          {showRules &&
            rules.conditions.map((c, j) => (
              <button
                className="chip ell"
                title={conditionText(w, c)}
                onClick={() =>
                  apply({ ...rules, conditions: rules.conditions.filter((_, k) => j !== k) })
                }
                key={j}
              >
                {conditionText(w, c)} <I.X />
              </button>
            ))}
          {showRules && (
            <Button
              small
              variant="link"
              onClick={() => apply({ conditions: active.conditions, match: active.match })}
            >
              恢复视图
            </Button>
          )}
        </div>
      )}
      {task && (
        <div className="row track-tools">
          <Dropdown
            items={modes.map((label, j) => ({
              label,
              icon: [I.TextColumns, I.ListChecks, I.ChartBar][j],
              active: mode === label,
              onClick: () => {
                setMode(label)
                select([])
              },
            }))}
          >
            <Button variant="text">
              <I.TextColumns className="blue" size={16} />
              {mode}
              <I.CaretDown size={12} weight="fill" />
            </Button>
          </Dropdown>
          {!gantt && (
            <>
              <span className="vline" />
              {columns}
            </>
          )}
          {sortMenu}
          {!work && !gantt && (
            <Button
              variant="text"
              className={expanded ? 'blue' : ''}
              aria-pressed={expanded}
              icon={expanded ? I.CornersIn : I.CornersOut}
              onClick={() => expand(!expanded)}
            >
              {expanded ? '全部收起' : '默认展开'}
            </Button>
          )}
        </div>
      )}
    </>
  )
  const content = (
    <div className={cx('tracker', version ? 'embedded-list' : 'panel content-panel')}>
      {controls}
      <div className={cx('list-content', !task && 'bugs-content', gantt && 'gantt-content')}>
        {gantt && items.length ? (
          <Timeline items={items} grouped={false} />
        ) : (
          <Issues
            key={mode + expanded}
            items={items}
            kind={kind}
            work={work}
            selection={work ? undefined : { ids: chosen.map((i) => i.id), set: select }}
            expanded={expanded}
            hidden={hidden}
            empty={
              <Empty title={'没有符合条件的' + kind} note="试试清除关键词或调整筛选条件">
                <Button
                  small
                  onClick={() => {
                    setQuery('')
                    apply({ match: 'all', conditions: [] })
                  }}
                >
                  清空筛选
                </Button>
              </Empty>
            }
          />
        )}
      </div>
      {chosen.length > 0 && <Batch rows={chosen} clear={() => select([])} />}
    </div>
  )
  if (version) return content
  return (
    <Split
      sidebar={
        <ViewTree
          views={views}
          active={active}
          change={go}
          create={() => saveView(rules)}
          remove={(v) => {
            useApp.setState({ mobileSide: false })
            setRemove(v)
          }}
        />
      }
    >
      {content}
      {save && <EditView view={save} onClose={() => setSave(undefined)} onChange={go} />}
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
    </Split>
  )
}
