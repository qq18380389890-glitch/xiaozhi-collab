import { useState, useEffect, type ReactNode } from 'react'
import { app, useApp, useData } from '../store'
import { type Config, type TaskSpec, me } from '../domain/types'
import { who } from '../domain/utils'
import {
  Avatar,
  Button,
  Check,
  Confirm,
  Field,
  IconButton,
  Input,
  Modal,
  Popover,
  Search,
  Select,
  cx,
} from './ui'
import { PeoplePicker, personLabel } from './PeoplePicker'
import { draftKey } from '../services/space'
import * as I from '../icons'

export type Scope = Pick<TaskSpec, 'audience' | 'managers' | 'pms'>
type Draft<T> = { base: Config; data: T; time: number }

export function useTemplateDraft<T extends Config>(
  base: Config,
  initial: () => T,
  close: () => void,
  firstStep = 0,
) {
  const slot = draftKey(base.category, base.id)
  const [cached, read] = useState<Draft<T> | undefined>(() => {
    try {
      const draft = JSON.parse(sessionStorage.getItem(slot) || 'null') as Draft<T> | null
      if (draft?.data && JSON.stringify(base) === JSON.stringify(draft.base)) return draft
    } catch {
      /* Session storage may be unavailable in offline mode. */
    }
  })
  const [data, set] = useState(initial),
    [dirty, touch] = useState(false)
  const [recent, at] = useState(0),
    [leaving, ask] = useState(false)
  const [step, go] = useState(firstStep),
    [attempt, validate] = useState(false)
  const [visited, visit] = useState([firstStep])
  const pending = useApp((s) => s.pending)
  const change = (next: T) => {
    set(next)
    touch(true)
    const time = Date.now()
    try {
      sessionStorage.setItem(slot, JSON.stringify({ base, data: next, time }))
      at(time)
    } catch {
      at(-1)
    }
  }
  function forget() {
    try {
      sessionStorage.removeItem(slot)
    } catch {
      /* tab storage disabled */
    }
    read(undefined)
  }
  const leave = () => {
    if (!pending) {
      if (dirty) ask(true)
      else close()
    }
  }
  function navigate(i: number) {
    go(i)
    if (!visited.includes(i)) visit([...visited, i])
  }
  async function publish(value: Config, errors: (string | undefined)[]) {
    if (pending) return
    const j = errors.findIndex(Boolean)
    if (j >= 0) {
      validate(true)
      navigate(j)
      app().notify(errors[j]!, 'error')
      return
    }
    if (await app().send({ type: 'config', value }, base.category.slice(0, 4) + '已发布')) {
      forget()
      close()
    }
  }
  const dialogs = (
    <>
      {cached && (
        <Confirm
          title="发现未发布的草稿"
          label="继续编辑"
          onClose={forget}
          onConfirm={() => {
            set(cached.data)
            touch(true)
            at(cached.time)
            read(undefined)
          }}
        >
          是否恢复这个标签页中暂存的「{cached.data.name || '未命名模版'}」？取消会清除草稿。
        </Confirm>
      )}
      {leaving && (
        <Modal
          width={460}
          title="退出编辑？"
          onClose={() => ask(false)}
          footer={
            <>
              <Button onClick={() => ask(false)}>继续编辑</Button>
              <Button
                className="red"
                onClick={() => {
                  forget()
                  close()
                }}
              >
                放弃修改
              </Button>
              {recent > 0 && (
                <Button variant="primary" onClick={close}>
                  保留草稿并退出
                </Button>
              )}
            </>
          }
        >
          <div className="dialog-body">
            当前修改还未发布。
            {recent > 0 ? '草稿只保存在当前标签页，关闭标签页后将清除。' : '当前浏览器无法暂存草稿。'}
          </div>
        </Modal>
      )}
    </>
  )
  return {
    data,
    change,
    step,
    attempt,
    publish,
    studio: { step, navigate, leave, recent, dialogs, visited, pending, attempt, restoring: !!cached },
  }
}

function SaveTime({ value }: { value: number }) {
  const [now, tick] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => tick(Date.now()), 30000)
    return () => clearInterval(id)
  }, [])
  const min = Math.floor((now - value) / 60000)
  return (
    <small className="muted ell" data-tip={value > 0 ? '草稿暂存在当前标签页，发布后生效' : undefined}>
      {value > 0
        ? '最近保存：' + (min > 0 ? min + '分钟前' : '刚刚')
        : value < 0
          ? '草稿未保存'
          : '暂未修改'}
    </small>
  )
}
type StudioState = ReturnType<typeof useTemplateDraft>['studio']
export function TemplateStudio({
  title,
  tabs,
  errors,
  studio,
  save,
  children,
  bodyClass,
  validateCurrent = false,
  notice,
}: {
  title: string
  tabs: string[]
  errors: (string | undefined)[]
  studio: StudioState
  save: () => void
  children: ReactNode
  notice?: ReactNode
  bodyClass?: string
  validateCurrent?: boolean
}) {
  const { step, navigate, leave, visited, attempt, pending, recent, dialogs } = studio
  if (studio.restoring) return dialogs
  return (
    <Modal title={title} hiddenTitle className="workflow-editor template-studio" onClose={leave}>
      <div className="studio-head">
        <div className="row studio-title">
          <IconButton label="退出编辑" icon={I.ArrowLeft} onClick={leave} />
          <div className="col">
            <b className="ell" data-tip={title}>
              {title}
            </b>
            <SaveTime value={recent} />
          </div>
        </div>
        <nav aria-label="编辑步骤" className="studio-nav">
          {tabs.map((label, j) => {
            const error =
              (attempt || !!notice || (visited.includes(j) && (step !== j || validateCurrent))) &&
              errors[j]
            return (
              <button
                key={label}
                className={cx('row', step === j && 'selected', error && 'bad')}
                aria-current={step === j ? 'step' : undefined}
                aria-description={error || undefined}
                onClick={(e) => {
                  navigate(j)
                  e.currentTarget.scrollIntoView({ inline: 'nearest', block: 'nearest' })
                }}
                data-tip={error || undefined}
              >
                {error ? (
                  <I.WarningCircle weight="fill" />
                ) : notice !== undefined || visited.includes(j) ? (
                  <I.CheckCircle weight="fill" />
                ) : (
                  <I.Circle />
                )}
                <strong>0{j + 1}</strong>
                {label}
              </button>
            )
          })}
        </nav>
        <div className="studio-actions row g12">
          {notice}
          <Button
            variant="primary"
            className={cx(errors.some(Boolean) && 'is-incomplete')}
            busy={pending}
            onClick={save}
          >
            发布
          </Button>
        </div>
      </div>
      <div key={step} className={cx('studio-page', bodyClass)}>
        {children}
      </div>
      {dialogs}
    </Modal>
  )
}

export function TemplateBasics({
  value,
  scope,
  modify,
  change,
  attempt,
  children,
  withPM = true,
}: {
  value: Config
  scope: Scope
  modify: (p: Partial<Config>) => void
  change: (p: Scope) => void
  attempt: boolean
  children?: ReactNode
  withPM?: boolean
}) {
  const w = useData()
  const { managers = [me], audience, pms = [] } = scope
  const [q, search] = useState('')
  const taken = w.configs.some(
    (x) => x.category === value.category && x.id !== value.id && x.name === value.name.trim(),
  )
  const active = w.members.filter((m) => !m.removed)
  return (
    <div className="studio-card with-scroll">
      <div className="studio-basics col">
        <Field
          label="名称"
          required
          error={taken ? '已存在相同名称' : attempt && !value.name.trim() ? '请输入名称' : undefined}
        >
          <Input
            aria-label="名称"
            value={value.name}
            placeholder="请输入名称"
            maxLength={120}
            onChange={(e) => modify({ name: e.target.value })}
          />
        </Field>
        <Field label="说明">
          <Input
            aria-label="说明"
            value={value.description}
            placeholder="请输入说明"
            maxLength={2000}
            onChange={(e) => modify({ description: e.target.value })}
          />
        </Field>
        {children}
        <Field label="谁可以使用">
          <Select
            label="谁可以使用"
            options={['所有项目成员', '仅管理员和指定成员可使用', '仅管理员可使用']}
            value={
              audience === undefined
                ? '所有项目成员'
                : audience.length === 1 && audience[0] === 'admins'
                  ? '仅管理员可使用'
                  : '仅管理员和指定成员可使用'
            }
            onChange={(s) =>
              change({
                audience: s === '所有项目成员' ? undefined : s === '仅管理员可使用' ? ['admins'] : [],
              })
            }
          />
          {audience && !audience.includes('admins') && (
            <>
              <Popover
                width={330}
                content={
                  <PeoplePicker
                    label="指定成员"
                    values={audience}
                    setValues={(audience) => change({ audience })}
                    tags={6}
                  />
                }
              >
                <Button variant="link" small icon={I.Plus}>
                  添加成员
                </Button>
              </Popover>
              <div className="wrap">
                {audience.map((id) => (
                  <span className="scope-chip row" key={id}>
                    {id.includes(':') ? (
                      <I.Users size={18} className="blue" />
                    ) : (
                      <Avatar id={id} size={25} />
                    )}
                    {personLabel(w, id)}
                    <button
                      className="row"
                      aria-label={'移除 ' + personLabel(w, id)}
                      onClick={() => change({ audience: audience.filter((x) => x !== id) })}
                    >
                      <I.XCircle weight="fill" size={17} />
                    </button>
                  </span>
                ))}
              </div>
            </>
          )}
        </Field>
        <Field
          label={
            <span className="row g4">
              流程管理员{' '}
              <I.Info className="muted" data-tip="管理员可以编辑和维护此模版的流程" size={15} />
            </span>
          }
          required
          error={
            managers.length === 0
              ? '请至少添加一个管理员'
              : managers.some((id) => !active.some((m) => m.id === id))
                ? '选择成员已离职'
                : undefined
          }
        >
          <div className="wrap studio-managers">
            {managers.map((id) => (
              <div key={id} className="row studio-member">
                <Avatar id={id} size={46} />
                <div className="col">
                  <span className="ell">{who(w, id)}</span>
                  <button
                    className="muted"
                    onClick={() => change({ managers: managers.filter((x) => x !== id) })}
                  >
                    移除
                  </button>
                </div>
              </div>
            ))}
            <Popover
              width={276}
              content={
                <div className="col g8 studio-manager-chooser">
                  <Search value={q} set={search} placeholder="搜索成员" />
                  {active
                    .filter((m) => (m.name + m.group + m.dept).includes(q.trim()))
                    .map((m) => (
                      <Check
                        key={m.id}
                        checked={managers.includes(m.id)}
                        onChange={(on) =>
                          change({
                            managers: on ? [...managers, m.id] : managers.filter((x) => x !== m.id),
                          })
                        }
                      >
                        <Avatar id={m.id} size={26} />
                        {m.name}
                        <small className="muted">{m.group}</small>
                      </Check>
                    ))}
                  {!active.some((m) => (m.name + m.dept + m.group).includes(q.trim())) && (
                    <span className="muted center">暂无匹配成员</span>
                  )}
                </div>
              }
            >
              <button className="studio-member col">
                <I.Plus size={26} className="blue" />
                添加管理员
              </button>
            </Popover>
          </div>
        </Field>
        {withPM && (
          <Field
            label="默认责任PM"
            error={pms.some((id) => !active.some((m) => m.id === id)) ? '选择成员已离职' : undefined}
          >
            <PeoplePicker
              membersOnly
              label="默认责任PM"
              values={pms}
              setValues={(pms) => change({ pms })}
              tags={8}
            />
          </Field>
        )}
      </div>
    </div>
  )
}
