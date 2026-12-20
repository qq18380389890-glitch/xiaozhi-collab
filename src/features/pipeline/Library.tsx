import { useState } from 'react'
import { useData, app } from '../../store'
import { draftKey } from '../../services/space'
import { type Config } from '../../domain/types'
import { type Focus } from '../../domain/blueprint'
import { Blueprint } from './Blueprint'
import { PipelineTemplate } from './Template'
import { Confirm, Dropdown, IconButton, Empty, Search, cx } from '../../components/ui'
import * as I from '../../icons'
import '../../styles/pipe-library.css'

const blank: Config = {
  id: '',
  name: '',
  active: true,
  required: false,
  category: '管线模版管理',
  description: '',
  options: [],
}
function recentDraft() {
  try {
    const draft = JSON.parse(sessionStorage.getItem(draftKey(blank.category)) || 'null')
    if (draft?.data?.pipeline && draft?.base?.category === blank.category) return draft.data as Config
  } catch {
    /* Tab storage can be unavailable. */
  }
}
export function PipeIcon() {
  return (
    <span className="pipe-symbol center">
      <I.ArrowsLeftRight weight="bold" size={12} />
    </span>
  )
}
export function PipelineLibrary() {
  const w = useData()
  const [q, search] = useState(''),
    [selected, select] = useState<string>(),
    [editing, edit] = useState<{ base: Config; start?: Focus }>(),
    [deleting, ask] = useState<Config>()
  const draft = recentDraft()
  const configs = w.configs.filter((v) => v.category === blank.category && v.pipeline)
  const fits = (v: Config) => v.name.toLowerCase().includes(q.trim().toLowerCase())
  const list = configs.filter(fits),
    active = list.filter((c) => c.active),
    inactive = list.filter((c) => !c.active)
  if (draft && fits(draft)) inactive.unshift({ ...draft, name: draft.name || '未命名管线' })
  const current = [...active, ...inactive].find((c) => c.id === selected) || active[0] || inactive[0]
  const open = (c: Config, start?: Focus) => edit({ base: c.id ? c : blank, start })
  async function remove(c: Config) {
    if (!c.id || (await app().send({ type: 'config', value: c, remove: true }, '管线模板已删除'))) {
      try {
        sessionStorage.removeItem(draftKey(c.category, c.id))
      } catch {
        /* optional */
      }
      ask(undefined)
      select(undefined)
    }
  }
  function row(c: Config) {
    return (
      <div className={cx('pipe-lib-row row', c.id === selected && 'chosen')} key={c.id}>
        <button
          className="row g4"
          onClick={() => select(c.id)}
          onDoubleClick={() => open(c)}
          aria-pressed={c === current}
        >
          <PipeIcon />
          <span className="ell" data-tip={c.name}>
            {c.name}
          </span>
        </button>
        <Dropdown
          width={130}
          items={[
            { label: '编辑', onClick: () => open(c), icon: I.NotePencil },
            c.id && c.active
              ? {
                  label: '取消发布',
                  onClick: async () => {
                    await app().send({ type: 'config', value: { ...c, active: false } }, '已取消发布')
                  },
                }
              : undefined,
            { label: '删除', danger: true, onClick: () => ask(c), icon: I.Trash },
          ]}
        >
          <IconButton label={c.name + '操作'} icon={I.DotsThree} small />
        </Dropdown>
      </div>
    )
  }
  return (
    <div className="pipe-library">
      <aside className="with-scroll">
        <Search value={q} set={search} placeholder="搜索模板" />
        <div className="between">
          <b>管线模板列表</b>
          <IconButton label="新建管线模板" icon={I.Plus} small onClick={() => open(blank)} />
        </div>
        {active.map(row)}
        {!active.length && <span className="muted center">{q ? '暂无匹配模板' : '暂无已发布模板'}</span>}
        <div className="pipe-unpublished muted">未发布管线</div>
        {inactive.map(row)}
      </aside>
      <div className="pipe-preview">
        {current?.pipeline ? (
          <>
            <Blueprint value={current.pipeline} compact select={(focus) => open(current, focus)} />
            <IconButton
              label="编辑管线模板"
              className="pipe-edit"
              icon={I.NotePencil}
              onClick={() => open(current)}
            />
          </>
        ) : (
          <Empty title="暂无模板" />
        )}
      </div>
      {editing && <PipelineTemplate {...editing} close={() => edit(undefined)} />}
      {deleting && (
        <Confirm
          title="删除管线模板"
          danger
          label="删除"
          onClose={() => ask(undefined)}
          onConfirm={() => remove(deleting)}
        >
          确定删除「{deleting.name}」吗？删除后会保留已发起的实例。
        </Confirm>
      )}
    </div>
  )
}
