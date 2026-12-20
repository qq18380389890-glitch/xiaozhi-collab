import { useState } from 'react'
import { app, useData } from '../../store'
import { type Pipeline, type Config, me } from '../../domain/types'
import {
  blueprintProblems,
  compactStage,
  editablePipeline,
  emptyPipeline,
  type Focus,
  type PipeProblem,
} from '../../domain/blueprint'
import { TemplateStudio, useTemplateDraft, TemplateBasics } from '../../components/TemplateStudio'
import { Switch } from '../../components/Choice'
import { Button, Field, Modal, Popover, cx } from '../../components/ui'
import { PipeConfirm, useBlueprint } from './NodeEditor'
import * as I from '../../icons'

const folders = [
  '项目研发/产品与设计/功能迭代',
  '项目研发/产品与设计/体验走查',
  '项目研发/美术资产/角色设计',
  '项目研发/美术资产/场景制作',
  '项目研发/美术资产/特效与动画',
  '项目研发/技术研发/引擎工具',
  '项目研发/质量保障/回归测试',
  '运营活动/节日活动',
  '运营活动/版本投放',
  '基础建设/内部工具',
  '基础建设/通用组件',
  '版本管理/上线发布',
  '版本管理/版本封版',
  '其他',
]

function FolderPicker({
  value,
  write,
  close,
}: {
  value: string
  write: (folder: string) => void
  close: () => void
}) {
  const w = useData()
  const paths = [
    ...new Set([...folders, ...w.configs.map((c) => c.pipeline?.folder || '')].filter(Boolean)),
  ]
  const [active, select] = useState(value)
  const [expanded, toggle] = useState(
    value
      ? value.split('/').map((_, j) =>
          value
            .split('/')
            .slice(0, j + 1)
            .join('/'),
        )
      : ['项目研发', '项目研发/产品与设计'],
  )
  function group(parent = '', depth = 0): React.ReactNode {
    const list = [
      ...new Set(
        paths
          .filter((s) => s.startsWith(parent))
          .map((s) => s.slice(parent.length).split('/')[0])
          .filter(Boolean),
      ),
    ]
    return list.map((name) => {
      const id = parent + name,
        branch = paths.some((s) => s.startsWith(id + '/')),
        open = expanded.includes(id)
      return (
        <div key={id}>
          <div
            className={cx('bp-folder row', active === id && 'chosen')}
            style={{ paddingLeft: 12 * depth + 12 }}
          >
            {branch ? (
              <button
                onClick={() => toggle(open ? expanded.filter((s) => s !== id) : [...expanded, id])}
                aria-label={(open ? '收起' : '展开') + name}
                aria-expanded={open}
                className="center"
              >
                {open ? (
                  <I.CaretDown size={11} weight="fill" />
                ) : (
                  <I.CaretRight size={11} weight="fill" />
                )}
              </button>
            ) : (
              <span />
            )}
            <button onClick={() => select(id)} className="row g4" aria-pressed={active === id}>
              <I.Folder weight="fill" size={15} color="#5ba9ff" />
              <span className="ell" data-tip={id}>
                {name}
              </span>
              {active === id && <I.Check color="var(--blue)" size={16} className="push" />}
            </button>
          </div>
          {branch && open && group(id + '/', depth + 1)}
        </div>
      )
    })
  }
  return (
    <Modal
      className="version-dialog bp-folders"
      title="管线所属文件夹"
      width={480}
      onClose={close}
      footer={
        <>
          <Button onClick={close}>取消</Button>
          <Button
            variant="primary"
            disabled={!active}
            onClick={() => {
              write(active)
              close()
            }}
          >
            确定
          </Button>
        </>
      }
    >
      <div className="dialog-body with-scroll">{group()}</div>
    </Modal>
  )
}

type Configured = Config & { pipeline: Pipeline }
type ProblemItem = PipeProblem & { page: number }
export function PipelineTemplate({
  base,
  close,
  start,
}: {
  base: Config
  close: () => void
  start?: Focus
}) {
  const w = useData()
  const {
    data: c,
    change,
    step,
    attempt,
    publish,
    studio,
  } = useTemplateDraft<Configured>(
    base,
    () => ({
      ...base,
      pipeline: { managers: [me], ...editablePipeline(base.pipeline || emptyPipeline()) },
    }),
    close,
    start ? 1 : 0,
  )
  const p = c.pipeline
  const update = (pipeline: Pipeline) => change({ ...c, pipeline })
  const patch = (opts: Partial<Pipeline>) => update({ ...p, ...opts })
  const edit = useBlueprint(p, update, studio.restoring ? undefined : start)
  const [folder, open] = useState(false),
    [problems, list] = useState(false),
    [trim, ask] = useState<number>()
  const issues: ProblemItem[] = []
  const add = (text: string) => issues.push({ text, page: 0 })
  if (!c.name.trim()) add('名称为空，请填写')
  else if (w.configs.some((x) => x.id !== c.id && x.category === c.category && x.name === c.name.trim()))
    add('已存在相同名称')
  if (!p.folder) add('所属分类为空，请选择')
  if (!p.managers?.length) add('请至少添加一个管理员')
  if (
    [...(p.managers || []), ...(p.pms || [])].some(
      (uid) => !w.members.some((m) => m.id === uid && !m.removed),
    )
  )
    add('选择成员已离职')
  if (p.audience && !p.audience.length) add('请添加可以使用该模板的成员')
  issues.push(
    ...blueprintProblems(w, p, { trim: true, template: true }).map((item) => ({ ...item, page: 1 })),
  )
  const tabs = ['基础信息', '管线编辑', '高级设置']
  const errors = tabs.map((_, page) => issues.find((i) => i.page === page)?.text)
  function go(item: ProblemItem, fix = false) {
    list(false)
    studio.navigate(item.page)
    if (item.focus) {
      if (fix && item.action === '自动消除') ask(item.focus.index)
      else if (fix && item.action) edit.remove(item.focus)
      else edit.select(item.focus)
    }
  }
  function save() {
    if (issues.length) list(true)
    const name = c.name.trim()
    void publish(
      { ...c, name, active: true, options: p.stages.map((s) => s.name), pipeline: { ...p, name } },
      errors,
    )
  }
  const notice =
    issues.length && (attempt || step > 0 || studio.visited.length > 1) ? (
      <Popover
        open={problems}
        onChange={list}
        width={344}
        className="bp-issues"
        align="end"
        content={
          <>
            <p className="secondary">以下内容不完善，请修改后发布：</p>
            {tabs.map(
              (name, page) =>
                errors[page] && (
                  <section className="col g12" key={name}>
                    <strong>{name}</strong>
                    {issues
                      .filter((v) => v.page === page)
                      .map((item, j) => (
                        <div className="row" key={j}>
                          <button className="grow break" onClick={() => go(item)}>
                            {item.text}
                          </button>
                          {item.action && (
                            <button className="blue" onClick={() => go(item, true)}>
                              {item.action}
                            </button>
                          )}
                        </div>
                      ))}
                  </section>
                ),
            )}
          </>
        }
      >
        <button className="bp-issue-count row g4" aria-label={issues.length + '项不完善'}>
          {issues.length}
          <span>项不完善</span>
          <I.CaretDown size={12} />
        </button>
      </Popover>
    ) : null
  return (
    <TemplateStudio
      title="管线编辑"
      tabs={tabs}
      errors={errors}
      notice={notice}
      studio={studio}
      save={save}
      bodyClass={'bp-studio bp-page-' + step}
    >
      {step === 0 ? (
        <TemplateBasics
          value={c}
          scope={p}
          modify={(next) => change({ ...c, ...next, pipeline: p })}
          change={patch}
          attempt={attempt}
        >
          <Field label="所属分类" required error={attempt && !p.folder ? '请选择管线所属文件夹' : ''}>
            <button
              className="row bp-folder-button"
              aria-label="所属分类"
              aria-haspopup="dialog"
              onClick={() => open(true)}
            >
              <span className="ell">{p.folder || '(空)'}</span>
              <I.CaretDown weight="fill" className="muted push" size={13} />
            </button>
          </Field>
          {folder && (
            <FolderPicker
              value={p.folder || ''}
              write={(folder) => patch({ folder })}
              close={() => open(false)}
            />
          )}
        </TemplateBasics>
      ) : step === 1 ? (
        edit.board
      ) : (
        <div className="studio-card with-scroll">
          <div className="studio-basics col">
            <section className="col g12">
              <div className="between">
                <b>下发全部任务后完成阶段</b>
                <Switch
                  label="下发全部任务后完成阶段"
                  checked={!!p.requireAll}
                  onChange={(requireAll) => patch({ requireAll })}
                />
              </div>
              <span className="secondary">开启后，该阶段所有任务都需下发并完成，才能进入下一阶段。</span>
            </section>
            <section className="col g12">
              <div className="between">
                <b>任务名称添加实例前缀</b>
                <Switch
                  label="任务名称添加实例前缀"
                  checked={p.prefix !== false}
                  onChange={(prefix) => patch({ prefix })}
                />
              </div>
              <span className="secondary">
                下发任务时，自动在任务名称前加上所属实例的名称，方便在任务列表中辨认。
              </span>
            </section>
          </div>
        </div>
      )}
      {edit.dialogs}
      {trim !== undefined && (
        <PipeConfirm
          title="自动消除"
          close={() => ask(undefined)}
          confirm={() => {
            update(compactStage(p, trim))
            ask(undefined)
            app().notify('操作成功')
          }}
        >
          是否确认由系统自动消除【{p.stages[trim].name}
          】阶段首尾存在的无任务空白时间？消除后，阶段时长会自动调整。
        </PipeConfirm>
      )}
    </TemplateStudio>
  )
}
