import { useState } from 'react'
import { app, useApp, useData } from '../store'
import type { Config, Issue } from '../domain/types'
import { current, dateStr, diffDays, ended, late, today } from '../domain/utils'
import type { Focus } from '../domain/blueprint'
import { Button, cx, Empty, IconButton, Select, Status, Tabs } from '../components/ui'
import { Split, RecoverSide } from '../components/Shell'
import { Blueprint } from './pipeline/Blueprint'
import { PipelineTemplate } from './pipeline/Template'
import { Preview } from './pipeline/Preview'
import { Instance } from './pipeline/Instance'
import * as I from '../icons'

function LibraryPreview({ template }: { template: Config }) {
  const [focus, select] = useState<Focus>(),
    [edit, change] = useState(false)
  return (
    <>
      <div className="row pipe-template-head">
        <RecoverSide />
        <b>任务详情</b>
        <IconButton
          small
          variant="plain"
          className="push"
          label="编辑管线模板"
          icon={I.PencilSimpleLine}
          onClick={() => change(true)}
        />
      </div>
      <Blueprint value={template.pipeline!} compact select={select} active={focus} />
      {focus && <Preview value={template.pipeline!} focus={focus} close={() => select(undefined)} />}
      {edit && <PipelineTemplate base={template} close={() => change(false)} />}
    </>
  )
}
function InstanceItem({ item: i, active }: { item: Issue; active: boolean }) {
  const stage = current(i)
  const behind = !ended(i) && !!stage && stage.end < today()
  const soon = !ended(i) && !behind && stage && diffDays(stage.end, today()) <= 1
  return (
    <button
      className={cx('pipe-item col', active && 'active')}
      data-tip={i.title}
      aria-current={active ? 'page' : undefined}
      onClick={() => app().go('管线', { sub: i.id })}
    >
      <span className="row g4">
        <span className="ell grow">
          {i.id} {i.title}
        </span>
        <Status value={i.status} />
      </span>
      <small className="row g4">
        <I.CalendarBlank size={13} />
        <span className="ell">
          {dateStr(i.start)} - {dateStr(i.end)}
        </span>
      </small>
      {stage && (
        <small className="row g4">
          <I.Flag size={13} />
          <span className="ell grow">{stage.name}</span>
          {behind || late(i) ? (
            <span className="pipe-risk red">逾期</span>
          ) : soon ? (
            <span className="pipe-risk">临期</span>
          ) : null}
        </small>
      )}
    </button>
  )
}

export default function Pipelines() {
  const w = useData(),
    route = useApp((s) => s.route)
  const items = w.items.filter((i) => i.kind === '管线实例' && i.pipeline)
  const templates = w.configs.filter((c) => c.category === '管线模版管理' && c.active && c.pipeline)
  const path = route.sub
  const picked = items.find((i) => i.id === path)
  const [mode, show] = useState('未完成实例')
  const filter = picked && ended(picked) ? '所有实例' : mode
  const [preview, previewing] = useState(false)
  const templateFrom = (i: Issue) =>
    templates.find((c) => c.id === i.pipeline?.templateId) || templates.find((c) => c.name === i.type)
  const typeFor = (i: Issue) => templateFrom(i)?.name || i.type
  const all = [...new Set([...templates.map((t) => t.name), ...items.map(typeFor)])]
  const chosen =
    path === 'all'
      ? ''
      : picked
        ? typeFor(picked)
        : templates.find((c) => c.id === path)?.name || all.find((n) => path === n) || all[0] || ''
  const template = templates.find((c) => c.name === chosen)
  const list = items.filter(
    (i) => (!chosen || typeFor(i) === chosen) && (filter === '所有实例' || !ended(i)),
  )
  const selected = list.find((x) => x.id === path) || list[0]
  const reading = !!template && preview
  function choose(name: string) {
    previewing(false)
    app().go('管线', { sub: name ? templates.find((c) => c.name === name)?.id || name : 'all' })
  }
  const view = (name: string) => {
    if (name === '未完成实例' && picked && ended(picked)) choose(chosen)
    show(name)
    previewing(false)
  }
  return (
    <Split
      narrow
      className="pipeline-page"
      sidebar={
        <>
          <div className="pipe-nav row g4">
            <Select
              value={chosen}
              label="选择管线"
              onChange={choose}
              options={[{ value: '', label: '全部管线' }, ...all]}
            />
            <IconButton
              label={reading ? '返回管线实例' : '查看模板'}
              icon={I.FileMagnifyingGlass}
              className={cx('pipe-preview-toggle', reading && 'active')}
              small
              aria-pressed={reading}
              disabled={!template}
              onClick={() => previewing(!reading)}
            />
          </div>
          <div className="pipe-create">
            <Button
              variant="primary"
              onClick={() => app().edit({ kind: '管线实例', template: template?.id })}
            >
              新建管线实例
            </Button>
            {!!list.length && <small className="muted">管线实例列表</small>}
          </div>
          <div className="pipe-list with-scroll" onClick={() => previewing(false)}>
            {list.map((i) => (
              <InstanceItem key={i.id} item={i} active={!reading && selected?.id === i.id} />
            ))}
            {!list.length && <small className="pipe-none center">当前没有已发布的管线实例</small>}
          </div>
          <div className="center sidebar-tabs">
            <Tabs items={['未完成实例', '所有实例']} kind="segment" value={filter} set={view} />
          </div>
        </>
      }
    >
      <div className="panel content-panel pipe-content">
        {reading ? (
          <LibraryPreview key={template.id} template={template} />
        ) : selected ? (
          <Instance key={selected.id} issue={selected} />
        ) : (
          <>
            <RecoverSide />
            <Empty title="请在左侧管线实例列表选取管线实例" />
          </>
        )}
      </div>
    </Split>
  )
}
