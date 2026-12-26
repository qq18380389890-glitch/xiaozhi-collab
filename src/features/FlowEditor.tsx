import { useState } from 'react'
import { type WorkNode, type FormDef, type Issue } from '../domain/types'
import { asNodes, removeNode } from '../domain/graph'
import { loopLinks } from '../domain/canvas'
import { workflowIssues } from '../domain/workflow'
import { useData, useApp, app } from '../store'
import { Button, Modal, Confirm, IconButton, Popover, cx } from '../components/ui'
import { ProcessCanvas } from '../components/ProcessCanvas'
import { WorkContent } from './WorkContent'
import { TaskOutputs } from './TaskOutputs'
import * as I from '../icons'

function Guide() {
  return (
    <div className="work-properties">
      <div className="work-title">操作引导</div>
      <div className="work-guide">
        <h4 className="row g4">
          <I.Smiley weight="fill" size={18} color="#04a31a" />
          合规的流程图
        </h4>
        <p>一个完整的工作流，必须包含一个开始节点、一个结束节点与至少一个操作节点。</p>
        <p>将鼠标悬停在节点上，从输出口拖出连线，连接其他节点的输入口。</p>
        <div className="guide-art">
          <div className="row">
            <span>开始</span>
            <i />
            <b>操作节点</b>
            <i />
            <span>结束</span>
          </div>
          <div className="row">
            <b>操作节点</b>
            <i className="linked" />
            <b>操作节点</b>
          </div>
        </div>
        <h4 className="row g4">
          <I.SmileySad weight="fill" color="#fa3248" size={18} />
          不合规的流程图
        </h4>
        <p>当流程图中存在缺少输入或输出的节点，或者连线构成回环时，需要先修正才能保存。</p>
        <div className="guide-art error">
          <div className="row">
            <i />
            <b>操作节点</b>
            <span className="grow" />
            <b>操作节点</b>
            <i />
          </div>
          <div className="row cycle">
            <b>操作节点</b>
            <i />
            <b>操作节点</b>
          </div>
        </div>
        <p>右键单击空白处添加独立节点。选中节点或连线后按 Delete 删除，拖动空白处可平移画布。</p>
      </div>
    </div>
  )
}

export function FlowEditor({
  value,
  close,
  save,
  issue,
  form = [],
  art = false,
}: {
  value: WorkNode[]
  close: () => void
  save?: (nodes: WorkNode[]) => void
  issue?: Issue
  form?: FormDef[]
  art?: boolean
}) {
  const w = useData(),
    busy = useApp((s) => s.pending)
  const [initial] = useState(value)
  const [nodes, set] = useState(value)
  const [selected, choose] = useState(''),
    [deleting, ask] = useState('')
  const [confirm, discard] = useState(false),
    [outputs, list] = useState(false),
    [errors, show] = useState(false)
  const problems = workflowIssues(w, nodes, form, art)
  const locked = new Set(issue?.tickets.filter((t) => t.began || t.finished).map((t) => t.id))
  const original = issue ? asNodes(issue.tickets) : []
  const invalid = new Set(problems.map((p) => p.id))
  const loops = problems.some((p) => p.category === '构成回环')
    ? loopLinks(nodes)
    : new Map<string, Set<string>>()
  for (const id of loops.keys()) invalid.add(id)
  const changed = JSON.stringify(initial) !== JSON.stringify(nodes)
  const node = nodes.find((n) => n.id === selected)
  function select(id: string) {
    list(false)
    choose(id)
  }
  const dropped = nodes.find((n) => n.id === deleting)
  function update(rows: WorkNode[]) {
    const violation = original.find(
      (n) =>
        locked.has(n.id) &&
        !rows.some((x) => x.id === n.id && x.after.join() === n.after.join() && x.source === n.source),
    )
    if (violation) {
      app().notify('已开始的工单不能删除或更改前置连线', 'error')
      return
    }
    set(rows)
  }
  function leave() {
    if (!busy) {
      if (changed) discard(true)
      else close()
    }
  }
  async function submit() {
    if (problems.length) {
      show(true)
      return
    }
    if (issue) {
      if (
        !changed ||
        (await app().send({ type: 'workflow', id: issue.id, steps: nodes }, '工作流程已保存'))
      )
        close()
    } else save?.(nodes)
  }
  return (
    <Modal title="配置工作流程" onClose={leave} hiddenTitle className="workflow-editor">
      <div className="flow-editor-head row">
        <IconButton icon={I.X} label="退出工作流程" onClick={leave} />
        <h2>配置工作流程</h2>
        <span className="grow" />
        {problems.length > 0 && (
          <Popover
            width={336}
            align="end"
            className="error-balloon"
            open={errors}
            onChange={show}
            content={
              <div className="col g12">
                <span className="secondary">以下内容不合规，请修改后保存</span>
                {[...new Set(problems.map((p) => p.category))].map((group) => (
                  <div className="problem-list col g4" key={group}>
                    <strong>{group}</strong>
                    {problems
                      .filter((p) => p.category === group)
                      .map((p, k) => (
                        <button
                          key={k}
                          onClick={() => {
                            const target =
                              p.id || (p.category === '构成回环' && loops.keys().next().value)
                            if (target) select(target)
                            show(false)
                          }}
                        >
                          {p.message}
                        </button>
                      ))}
                  </div>
                ))}
              </div>
            }
          >
            <Button small className="workflow-problems">
              {problems.length}项不合规
              <I.CaretDown weight="fill" size={12} />
            </Button>
          </Popover>
        )}
        <Button
          variant="primary"
          busy={busy}
          className={cx(problems.length && 'has-errors')}
          disabled={!!issue && !changed && !problems.length}
          onClick={submit}
        >
          保存
        </Button>
      </div>
      <div className={cx('process-pair', (outputs || node) && 'property-open')}>
        <ProcessCanvas
          nodes={nodes}
          selected={selected}
          select={select}
          update={update}
          invalid={invalid}
          loops={loops}
          locked={locked}
          remove={ask}
          issue={issue}
          art={art}
          showOutputs={() => list(!outputs)}
          showingOutputs={outputs}
        />
        {outputs ? (
          <TaskOutputs
            nodes={nodes}
            form={form}
            selected={selected}
            locked={locked}
            update={update}
            select={select}
            close={() => list(false)}
          />
        ) : node ? (
          <WorkContent
            key={node.id}
            node={node}
            nodes={nodes}
            form={form}
            locked={locked.has(node.id)}
            update={update}
            patch={(patch) => update(nodes.map((n) => (n === node ? { ...n, ...patch } : n)))}
            close={() => select('')}
            remove={() => ask(node.id)}
          />
        ) : (
          <Guide />
        )}
      </div>
      {dropped && (
        <Confirm
          danger
          title="删除节点"
          label="确认"
          onClose={() => ask('')}
          onConfirm={() => {
            update(removeNode(nodes, deleting))
            select('')
            ask('')
          }}
        >
          删除「{dropped.name}」将同步移除相关引用，并衔接前后工单。确认删除吗？
        </Confirm>
      )}
      {confirm && (
        <Confirm
          danger
          title="放弃未保存的内容？"
          label="放弃修改"
          onClose={() => discard(false)}
          onConfirm={close}
        >
          退出后将丢失本次工作流程的修改。
        </Confirm>
      )}
    </Modal>
  )
}
