import { useState } from 'react'
import {
  Button,
  Field,
  IconButton,
  Input,
  MemberSelect,
  Modal,
  Select,
  VersionSelect,
} from '../components/ui'
import {
  groups,
  priorities,
  type SavedView,
  type Condition,
  type Kind,
  type Workspace,
} from '../domain/types'
import { statesOf, who, verName } from '../domain/utils'
import { app, useApp, useData } from '../store'
import * as I from '../icons'

export type Rules = Pick<SavedView, 'conditions' | 'match'>
const fields: Condition['field'][] = [
  '状态',
  '优先级',
  '负责人',
  '所属版本',
  '任务类型',
  '名称',
  '是否逾期',
  '业务组',
]
const makeCondition = (
  field: Condition['field'],
  value: string,
  op: Condition['op'] = '等于',
): Condition => ({ field, op, value })
export function presets(kind: '任务' | '缺陷') {
  function view(
    id: string,
    name: string,
    conditions: Condition[] = [],
    scope: SavedView['scope'] = '公共',
  ): SavedView {
    return { id, name, scope, kind, conditions, query: '', match: 'all' }
  }
  return [
    view('all', '全部'),
    view('open', '未完成', [makeCondition('状态', kind === '任务' ? '已完成' : '关闭', '不等于')]),
    ...(kind === '缺陷' ? [view('verify', '回归验收中', [makeCondition('状态', '回归验证中')])] : []),
    view('scenes', '场景视图', [makeCondition('名称', '场景', '包含')]),
    view('lighting', '灯光视图', [makeCondition('名称', kind === '任务' ? '灯光' : '光', '包含')]),
    view('assets', '美术资产', [makeCondition('所属版本', 'v2')]),
    view('critical', '高优先级', [makeCondition('优先级', 'P0')]),
    view(
      'review',
      '走查专用A',
      [makeCondition('状态', kind === '任务' ? '进行中' : '回归验证中')],
      '个人',
    ),
    view('ready', '发布就绪', [makeCondition('状态', kind === '任务' ? '已完成' : '关闭')], '个人'),
  ]
}
export function conditionText(w: Workspace, { field, op, value }: Condition) {
  return (
    field +
    ' ' +
    op +
    ' “' +
    (field === '负责人' ? who(w, value) : field === '所属版本' ? verName(w, value) : value) +
    '”'
  )
}
export function FilterBuilder({
  rules,
  kind,
  onApply,
  onSave,
}: {
  rules: Rules
  kind: Kind
  onApply: (r: Rules) => void
  onSave?: (r: Rules) => void
}) {
  const [conditions, set] = useState(rules.conditions),
    [match, mode] = useState(rules.match)
  const w = useData()
  const defaultCondition = makeCondition('状态', statesOf(kind)[0])
  const choices: Record<Condition['field'], readonly string[]> = {
    状态: statesOf(kind),
    优先级: priorities,
    负责人: w.members.filter((m) => !m.removed).map((m) => m.id),
    所属版本: ['', ...w.versions.map((v) => v.id)],
    任务类型: [...new Set(w.items.filter((i) => i.kind === kind).map((i) => i.type))],
    名称: [],
    是否逾期: ['是', '否'],
    业务组: groups,
  }
  function change(j: number, c: Condition) {
    set(conditions.map((old, k) => (k === j ? c : old)))
  }
  const valid = conditions.every((c) => c.value.trim() !== '' || c.field === '所属版本')
  return (
    <div className="col g12 filter-builder">
      <div className="row">
        <strong>筛选条件</strong>
        <span className="grow" />
        <span className="secondary text-sm">符合以下</span>
        <Select
          label="匹配方式"
          value={match}
          onChange={mode}
          options={[
            { label: '全部条件', value: 'all' },
            { label: '任一条件', value: 'any' },
          ]}
        />
      </div>
      {conditions.map((c, j) => {
        const value = (val: string) => change(j, { ...c, value: val })
        return (
          <div className="filter-line" key={j}>
            <Select
              label={'筛选字段 ' + (j + 1)}
              value={c.field}
              onChange={(field) =>
                change(
                  j,
                  makeCondition(field, choices[field][0] || '', field === '名称' ? '包含' : '等于'),
                )
              }
              options={fields}
            />
            <Select
              label="比较方式"
              value={c.op}
              onChange={(op) => change(j, { ...c, op })}
              options={c.field === '名称' ? ['等于', '不等于', '包含'] : ['等于', '不等于']}
            />
            {c.field === '名称' ? (
              <Input
                aria-label="名称条件"
                maxLength={120}
                value={c.value}
                placeholder="输入名称"
                onChange={(e) => value(e.target.value)}
              />
            ) : c.field === '负责人' ? (
              <MemberSelect value={c.value} onChange={value} />
            ) : c.field === '所属版本' ? (
              <VersionSelect value={c.value} onChange={value} />
            ) : (
              <Select label="条件值" value={c.value} onChange={value} options={choices[c.field]} />
            )}
            <IconButton
              label={'删除条件 ' + (j + 1)}
              icon={I.MinusCircle}
              onClick={() => set(conditions.filter((_, k) => k !== j))}
            />
          </div>
        )
      })}
      <div className="between">
        <Button
          variant="link"
          icon={I.Plus}
          disabled={conditions.length >= 10}
          onClick={() => set([...conditions, defaultCondition])}
        >
          添加条件
        </Button>
        <Button variant="text" small onClick={() => set([])}>
          清空条件
        </Button>
      </div>
      <div className="row">
        <small className="grow secondary">
          {conditions.length ? conditions.length + ' 条条件' : '未设置筛选条件'}
        </small>
        {onSave && (
          <Button disabled={!valid} onClick={() => onSave({ conditions, match })}>
            另存为视图
          </Button>
        )}
        <Button disabled={!valid} variant="primary" onClick={() => onApply({ conditions, match })}>
          确定
        </Button>
      </div>
    </div>
  )
}
export function EditView({
  view,
  onClose,
  onChange,
}: {
  view: SavedView
  onClose: () => void
  onChange: (id: string) => void
}) {
  const [name, set] = useState(view.name),
    [scope, change] = useState(view.scope)
  const w = useData(),
    pending = useApp((s) => s.pending)
  const duplicate = [...presets(view.kind === '任务' ? '任务' : '缺陷'), ...w.views].some(
    (v) => v.kind === view.kind && v.name === name.trim() && v.id !== view.id,
  )
  async function save() {
    const res = await app().send(
      { type: 'view', value: { ...view, name: name.trim(), scope } },
      '已保存视图',
    )
    if (res?.created) {
      onChange(res.created)
      onClose()
    }
  }
  return (
    <Modal
      title={view.id ? '更新视图' : '新建视图'}
      width={448}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>取消</Button>
          <Button variant="primary" disabled={!name.trim() || duplicate} busy={pending} onClick={save}>
            保存
          </Button>
        </>
      }
    >
      <div className="dialog-body col g16">
        <Field
          label="视图名称"
          required
          error={duplicate ? '已有同名视图' : undefined}
          hint={<small className="muted push">{name.length}/15</small>}
        >
          <Input
            aria-label="视图名称"
            placeholder="输入视图名称"
            maxLength={15}
            data-autofocus
            value={name}
            onChange={(e) => set(e.target.value)}
          />
        </Field>
        <Field label="保存位置">
          <Select label="保存位置" value={scope} onChange={change} options={['个人', '公共']} />
        </Field>
        <Field label={view.match === 'all' ? '需满足全部条件' : '需满足任一条件'}>
          <div className="wrap">
            {view.query && <span className="chip">搜索 “{view.query}”</span>}
            {view.conditions.map((c, j) => (
              <span className="chip ell" key={j}>
                {conditionText(w, c)}
              </span>
            ))}
            {!view.query && !view.conditions.length && <span className="muted">全部{view.kind}</span>}
          </div>
        </Field>
        <small className="muted">演示空间内的公共视图只在本次独立体验中可见。</small>
      </div>
    </Modal>
  )
}
