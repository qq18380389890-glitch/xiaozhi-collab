// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import '@testing-library/jest-dom/vitest'
import { Blob as NativeBlob } from 'node:buffer'
import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from '../src/App'
import { app, useApp } from '../src/store'
import { request } from '../src/services/api'
import { clearFiles, getFile, saveFile, validateFile } from '../src/services/files'
import { FilePreview } from '../src/components/Files'
import { TaskTemplate } from '../src/features/TaskTemplate'
import { ChildPlanEditor } from '../src/components/ChildPlanEditor'
import { PipeGraph } from '../src/features/pipeline/PipeGraph'
import { templatePipeline, seed } from '../src/domain/seed'
import { FieldDefinition, blankField } from '../src/features/Fields'

const initial = useApp.getInitialState()
const user = () => userEvent.setup()
beforeEach(() => {
  window.history.replaceState(null, '', '/?mode=local#/workbench')
  localStorage.clear()
  useApp.setState(initial, true)
  Object.assign(HTMLElement.prototype, { scrollIntoView: vi.fn(), scrollTo: vi.fn(), scrollBy: vi.fn() })
  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
    value: () => null,
    configurable: true,
  })
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  vi.stubGlobal('Blob', NativeBlob)
  Object.defineProperty(URL, 'createObjectURL', { value: () => 'blob:test', configurable: true })
  Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
async function openForm() {
  const u = user()
  render(<App />)
  await screen.findByRole('heading', { name: '我的待办' })
  await u.keyboard('{Alt>}n{/Alt}')
  await screen.findByRole('dialog', { name: '新建任务' })
  return u
}
describe('关键界面操作', () => {
  it('空表单定位错误，创建、查看并从存储重新加载', async () => {
    const u = await openForm()
    const confirm = screen.getByRole('button', { name: '确定' })
    await u.click(confirm)
    expect(screen.getByText('请填写任务名称')).toBeInTheDocument()
    expect(screen.getByLabelText('任务名称')).toHaveAttribute('aria-invalid', 'true')
    await u.type(screen.getByLabelText('任务名称'), '验证移动布局')
    await u.type(screen.getByLabelText('任务描述'), '核对详情抽屉')
    await u.click(confirm)
    expect(await screen.findByRole('dialog', { name: /任务详情 T/ })).toBeInTheDocument()
    const { workspace } = await request()
    expect(workspace.items[0].title).toBe('验证移动布局')
    expect(location.hash).toContain('id=' + workspace.items[0].id)
  })
  it('变更预览与筛选结果一致，取消不写入，确认后完成批量修改', async () => {
    const u = user()
    render(<App />)
    await u.click(await screen.findByRole('link', { name: '任务' }))
    fireEvent.change(screen.getByLabelText('输入搜索关键词'), { target: { value: 'T3293' } })
    expect(screen.getByText(/共 2 条任务数据/)).toBeInTheDocument()
    await u.click(screen.getByLabelText('选择全部'))
    const open = screen.getByRole('button', { name: '调整优先级' })
    await u.click(open)
    await u.click(screen.getByRole('combobox', { name: '优先级' }))
    await u.click(await screen.findByRole('option', { name: 'P0' }))
    expect(screen.getByText('影响 2 项')).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: '取消' }))
    expect(app().data?.rev).toBe(0)
    await u.click(open)
    await u.click(screen.getByRole('combobox', { name: '优先级' }))
    await u.click(await screen.findByRole('option', { name: 'P0' }))
    await u.click(screen.getByRole('button', { name: '确认变更' }))
    await waitFor(() => expect(app().data?.rev).toBe(1))
    expect(
      app()
        .data?.items.slice(0, 2)
        .map((i) => i.priority),
    ).toEqual(['P0', 'P0'])
  })
  it('详情填写的工单输出自动带入审核确认，提交后进入下一步', async () => {
    const u = user()
    render(<App />)
    const table = await screen.findByRole('table', { name: '任务列表' })
    await u.click(within(table).getByRole('button', { name: '任务启动/完成的后端校验' }))
    const detail = await screen.findByRole('dialog', { name: /任务详情 T32931/ })
    await u.type(within(detail).getByLabelText('填写工单输出'), '验收通过')
    await u.click(within(detail).getAllByRole('button', { name: '通过' })[0])
    const approval = await screen.findByRole('dialog', { name: '审核通过' })
    expect(within(approval).getByLabelText('工单输出')).toHaveValue('验收通过')
    expect(within(approval).getByText('发布就绪 · 梁远')).toBeInTheDocument()
    await u.click(within(approval).getByRole('button', { name: '确定' }))
    await waitFor(() => expect(app().data?.items[0].tickets[1].output).toBe('验收通过'))
    expect(location.hash).toContain('work=W31002')
  })
  it('待启动的管线和首阶段显示相同状态，启动后一起更新', async () => {
    const u = user()
    render(<App />)
    await u.click(await screen.findByRole('link', { name: '管线' }))
    await u.click(await screen.findByRole('button', { name: /R10697 版本封版流程验证/ }))
    expect(screen.getByRole('button', { name: /需求确认 2D 待启动/ })).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: '启动' }))
    await u.click(within(await screen.findByRole('dialog')).getByRole('button', { name: '确定' }))
    expect(await screen.findByRole('button', { name: /需求确认 2D 进行中/ })).toBeInTheDocument()
  })
  it('从高优先级链接进入时展开所在目录，筛选结果与标题一致', async () => {
    app().go('任务', { sub: 'critical' })
    render(<App />)
    expect(await screen.findByRole('button', { name: '高优先级' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(screen.getByText('共 2 条任务数据，8 条工单数据')).toBeInTheDocument()
  })
  it('管线分组控制任务展开，标题可进入详情，全选只提交已筛选的任务', async () => {
    const u = user()
    app().go('任务', { sub: 'critical' })
    render(<App />)
    const grid = within(await screen.findByRole('table', { name: '任务列表' }))
    const trigger = grid.getByRole('button', { name: '收起管线 R10702' })
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    expect(grid.queryByLabelText('选择 R10702')).toBeNull()
    expect(grid.queryByLabelText('展开工单 R10702')).toBeNull()
    await u.click(trigger)
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(grid.queryByText('T101368')).toBeNull()
    expect(screen.getByText('共 2 条任务数据，8 条工单数据')).toBeInTheDocument()
    await u.click(trigger)
    await u.click(grid.getByLabelText('选择全部'))
    expect(grid.getByLabelText('选择 T101368')).toBeChecked()
    await u.click(screen.getByRole('button', { name: '调整优先级' }))
    expect(screen.getByText('影响 2 项')).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: '取消' }))
    await u.click(
      grid.getByRole('button', { name: app().data!.items.find((i) => i.id === 'R10702')!.title }),
    )
    expect(app().route.id).toBe('R10702')
  })
  it('版本列表保留整版状态合计，搜索只改变当前命中数', async () => {
    app().go('版本', { v: 'v1', sub: '任务' })
    render(<App />)
    const total = await screen.findByLabelText('版本任务总量统计')
    expect(total).toHaveTextContent('已完成 7')
    expect(total).toHaveTextContent('总数 18')
    fireEvent.change(screen.getByRole('textbox', { name: '输入搜索关键词' }), {
      target: { value: 'T32931' },
    })
    expect(await screen.findByText(/共 1 条任务数据/)).toBeInTheDocument()
    expect(screen.getByLabelText('版本任务总量统计')).toHaveTextContent('总数 18')
    fireEvent.click(
      within(screen.getByRole('group', { name: '版本栏目' })).getByRole('button', { name: '缺陷' }),
    )
    expect(await screen.findByLabelText('版本缺陷总量统计')).toHaveTextContent('总数 16')
    expect(screen.queryByLabelText('版本任务总量统计')).toBeNull()
  })
  it('版本任务展开工单明细，窄屏宽屏切换后折叠状态独立', async () => {
    const initialWidth = window.innerWidth
    function resizeTo(width: number) {
      Object.defineProperty(window, 'innerWidth', { value: width, configurable: true })
      fireEvent(window, new Event('resize'))
    }
    try {
      resizeTo(1920)
      app().go('版本', { v: 'v1', sub: '任务' })
      render(<App />)
      fireEvent.click(await screen.findByRole('button', { name: '展开工单 T32931' }))
      const tickets = within(screen.getByRole('table', { name: 'T32931 工单明细' }))
      expect(tickets.getByRole('columnheader', { name: '实际工时' })).toBeInTheDocument()
      expect(tickets.getAllByRole('row')).toHaveLength(5)
      expect(tickets.getByRole('button', { name: '通过' })).toBeEnabled()
      resizeTo(1060)
      expect(screen.queryByRole('button', { name: '隐藏视图列表' })).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: '显示视图列表' }))
      fireEvent.click(screen.getByRole('button', { name: '隐藏视图列表' }))
      resizeTo(1920)
      expect(screen.getByRole('button', { name: '收起视图列表' })).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: '收起工单 T32931' }))
      expect(screen.queryByRole('table', { name: 'T32931 工单明细' })).toBeNull()
    } finally {
      resizeTo(initialWidth)
    }
  })
  it('复制内置视图时保留筛选条件且不覆盖原视图', async () => {
    const u = user()
    app().go('任务', { sub: 'critical' })
    render(<App />)
    await u.click(await screen.findByRole('button', { name: '视图操作 高优先级' }))
    await u.click(await screen.findByRole('menuitem', { name: '复制视图' }))
    const form = within(await screen.findByRole('dialog', { name: '新建视图' }))
    expect(form.getByRole('textbox', { name: '视图名称' })).toHaveValue('高优先级 副本')
    await u.click(form.getByRole('radio', { name: /^个人/ }))
    await u.click(form.getByRole('button', { name: '确定' }))
    expect(await screen.findByRole('heading', { name: '高优先级 副本' })).toBeInTheDocument()
    expect(screen.getByText('共 2 条任务数据，8 条工单数据')).toBeInTheDocument()
    expect(app().data?.views.some((v) => v.id === 'critical')).toBe(false)
  })
  it('公共视图按成员可见并允许切换个人类型', async () => {
    app().go('任务', { sub: 'acceptance' })
    render(<App />)
    expect(await screen.findByRole('heading', { name: '版本验收跟进' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '视图操作 版本验收跟进' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '新建视图' }))
    const form = within(await screen.findByRole('dialog', { name: '新建视图' }))
    expect(form.getByRole('radio', { name: /^公共/ })).toBeChecked()
    expect(form.getByRole('radio', { name: '部分项目成员' })).toBeChecked()
    expect(form.getByRole('button', { name: '确定' })).toBeDisabled()
    fireEvent.change(form.getByRole('textbox', { name: '视图名称' }), { target: { value: '验收清单' } })
    expect(form.getByRole('button', { name: '确定' })).toBeDisabled()
    fireEvent.click(form.getByRole('radio', { name: /^个人/ }))
    expect(form.getByRole('button', { name: '确定' })).toBeEnabled()
  })
  it('在关联缺陷查看流程图，切回工单时保留已选工单', async () => {
    app().go('任务', { id: 'T101360' })
    render(<App />)
    const body = within(await screen.findByRole('dialog', { name: '任务详情 T101360' }))
    expect(body.getByRole('button', { name: '收起工单信息' })).toBeInTheDocument()
    fireEvent.click(body.getByRole('button', { name: '关联缺陷' }))
    expect(body.getByRole('region', { name: '工作流程画布' })).toBeInTheDocument()
    expect(body.getByRole('button', { name: '解绑 B100331' })).toBeInTheDocument()
    expect(body.queryByRole('button', { name: '收起工单信息' })).toBeNull()
    fireEvent.click(body.getByRole('button', { name: '任务详情' }))
    expect(body.getByRole('button', { name: '收起工单信息' })).toBeInTheDocument()
  })
  it('编辑中出现版本冲突，允许返回复制草稿并重新加载', async () => {
    const u = await openForm()
    await u.type(screen.getByLabelText('任务名称'), '暂存')
    await u.type(screen.getByLabelText('任务描述'), '未提交的修改')
    await request(0, { type: 'comment', ids: ['T32931'], text: '模拟另一标签页更新' })
    await u.click(screen.getByRole('button', { name: '确定' }))
    const notice = await screen.findByRole('dialog', { name: '同步最新数据' })
    await u.click(within(notice).getByRole('button', { name: '返回检查' }))
    expect(screen.getByLabelText('任务名称')).toHaveValue('暂存')
    await u.click(screen.getByRole('button', { name: '确定' }))
    await u.click(await screen.findByRole('button', { name: '重新加载' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(app().data?.logs[0].text).toContain('另一标签页')
  })
  it('网络中断时显示本机入口，重试时恢复工作台', async () => {
    window.history.replaceState(null, '', '/#/workbench')
    const data = await import('../src/domain/seed')
    const fetcher = vi
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(Response.json({ workspace: data.seed() }))
    vi.stubGlobal('fetch', fetcher)
    render(<App />)
    expect(await screen.findByRole('alert')).toHaveTextContent('连接中断')
    expect(screen.getByRole('button', { name: '使用本机演示' })).toBeInTheDocument()
    await user().click(screen.getByRole('button', { name: '重新加载' }))
    expect(await screen.findByRole('heading', { name: '我的待办' })).toBeInTheDocument()
  })
})
describe('附件边界与本机存储', () => {
  const txt = () => new File(['用例通过'], '验收.txt', { type: 'text/plain' })
  it('拒绝空文件、未知类型、超限和重复的文件', () => {
    expect(validateFile(new File([], 'empty.txt'), [])).toContain('空文件')
    expect(validateFile(new File(['a'], 'x.html', { type: 'text/html' }), [])).toContain('支持')
    expect(
      validateFile(new File([new Uint8Array(5242881)], 'large.txt', { type: 'text/plain' }), []),
    ).toContain('5 MB')
    const f = txt()
    expect(validateFile(f, [{ id: '1', name: f.name, bytes: f.size, mime: f.type }])).toContain('已添加')
  })
  it('展示进度，预览文本，只清理当前空间引用的附件', async () => {
    const progress = vi.fn()
    const file = await saveFile(txt(), progress)
    const other = await saveFile(txt(), vi.fn())
    expect(progress).toHaveBeenLastCalledWith(100)
    const preview = render(<FilePreview file={file} onClose={vi.fn()} />)
    expect(await screen.findByText('用例通过')).toBeInTheDocument()
    preview.unmount()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:test')
    await clearFiles([file.id])
    expect(await getFile(file.id)).toBeUndefined()
    expect(await getFile(other.id)).toBeDefined()
    await clearFiles([other.id])
  })
  it('其他设备没有本机副本时解释原因，下载按钮禁用', async () => {
    render(
      <FilePreview
        file={{ id: 'missing', name: '测试.txt', bytes: 3, mime: 'text/plain' }}
        onClose={vi.fn()}
      />,
    )
    expect(await screen.findByText(/本机没有该文件/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '下载' })).toBeDisabled()
  })
})

it('人力按周翻页时同步日期筛选，今天回到原范围', async () => {
  const u = user()
  render(<App />)
  await u.click(await screen.findByRole('link', { name: '人力' }))
  const from = screen.getByLabelText('计划排期开始') as HTMLInputElement
  const until = screen.getByLabelText('计划排期结束') as HTMLInputElement
  const original = [from.value, until.value]
  const controls = within(screen.getByLabelText('排期视图控制'))
  await u.click(controls.getByRole('button', { name: '下一时段' }))
  expect(Date.parse(from.value) - Date.parse(original[0])).toBe(7 * 86400000)
  expect(Date.parse(until.value) - Date.parse(original[1])).toBe(7 * 86400000)
  await u.click(controls.getByRole('button', { name: '今天' }))
  expect([from.value, until.value]).toEqual(original)
  const grid = screen.getByLabelText('排期时间表')
  grid.scrollLeft = 1200
  await u.click(controls.getByRole('button', { name: '今天' }))
  expect(grid.scrollLeft).toBe(0)
})

describe('自绘选择器与日历', () => {
  it('键盘选取、禁用项跳过、Esc 取消，人员可检索，清空不提交额外选择', async () => {
    const { Select, MultiSelect } = await import('../src/components/ui')
    const u = user(),
      onChange = vi.fn(),
      setValues = vi.fn()
    render(
      <>
        <Select
          label="测试状态"
          options={['全部', { label: '已锁定', value: '锁', disabled: true }, '处理中']}
          value="全部"
          onChange={onChange}
        />
        <MultiSelect
          searchable
          label="同组人员"
          values={['小张']}
          setValues={setValues}
          options={['小张', '小王']}
        />
      </>,
    )
    const trigger = screen.getByRole('combobox', { name: '测试状态' })
    await u.click(trigger)
    expect(screen.getByRole('option', { name: '全部' })).toHaveAttribute('aria-selected', 'true')
    await u.keyboard('{ArrowDown}{Enter}')
    expect(onChange).toHaveBeenCalledWith('处理中')
    await u.click(trigger)
    await u.keyboard('{Escape}')
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    await u.click(screen.getByLabelText('同组人员'))
    await u.type(screen.getByRole('searchbox'), '王')
    expect(screen.queryByRole('option', { name: '小张' })).not.toBeInTheDocument()
    await u.keyboard('{Enter}')
    expect(setValues).toHaveBeenCalledWith(['小张', '小王'])
    await u.click(screen.getByText('清空'))
    expect(setValues).toHaveBeenLastCalledWith([])
  })
  it('人员筛选按选择顺序汇总跨组对象，搜索时仅显示候选且键盘可取消', async () => {
    const { PeoplePicker } = await import('../src/components/PeoplePicker')
    const u = user(),
      setValues = vi.fn()
    useApp.setState({ data: seed() })
    render(
      <PeoplePicker
        self
        label="负责人条件"
        values={['group:设计组', 'team:体验设计', 'u2']}
        setValues={setValues}
      />,
    )
    await u.click(screen.getByRole('combobox', { name: '负责人条件' }))
    const summary = within(screen.getByRole('group', { name: '已选项' }))
    expect(summary.getAllByRole('button').map((el) => el.textContent)).toEqual([
      '设计组',
      '体验设计',
      '陈屿',
    ])
    expect(screen.getByRole('option', { name: '陈屿' })).toHaveAttribute('aria-selected', 'true')
    await u.click(summary.getByRole('button', { name: '移除已选 体验设计' }))
    expect(setValues).toHaveBeenCalledWith(['group:设计组', 'u2'])
    const search = screen.getByRole('searchbox')
    expect(search).toHaveFocus()
    await u.type(search, '陈屿')
    expect(screen.queryByRole('group', { name: '已选项' })).not.toBeInTheDocument()
    await u.keyboard('{Enter}')
    expect(setValues).toHaveBeenLastCalledWith(['group:设计组', 'team:体验设计'])
  })
  it('范围错误不会提交，支持跨月选取与回车确认', async () => {
    const { DateRange } = await import('../src/components/ui')
    const u = user(),
      set = vi.fn()
    render(<DateRange start="2024-02-22" end="2024-02-28" set={set} />)
    await u.click(screen.getByLabelText('计划排期开始'))
    fireEvent.change(screen.getByLabelText('指定开始日期'), { target: { value: '2024-02-29' } })
    await u.click(screen.getByText('确定'))
    expect(screen.getByRole('alert')).toHaveTextContent('结束日期不能早于开始日期')
    expect(set).not.toHaveBeenCalled()
    await u.click(screen.getByLabelText('2024-02-29'))
    await u.click(screen.getByLabelText('下个月'))
    await u.click(screen.getByLabelText('2024-03-04'))
    expect(set).toHaveBeenLastCalledWith('2024-02-29', '2024-03-04')
    await u.click(screen.getByLabelText('计划排期结束'))
    fireEvent.change(screen.getByLabelText('指定结束日期'), { target: { value: '20240312' } })
    await u.keyboard('{Enter}')
    expect(set).toHaveBeenLastCalledWith('2024-02-22', '2024-03-12')
  })
})
it('批量提醒预览根据字段、对象及排除项生成剪贴板内容，不发送消息', async () => {
  const u = user()
  render(<App />)
  await u.click(await screen.findByRole('link', { name: '任务' }))
  fireEvent.change(screen.getByLabelText('输入搜索关键词'), { target: { value: 'T3293' } })
  await u.click(screen.getByLabelText('选择全部'))
  await u.click(screen.getByRole('button', { name: '批量提醒' }))
  const modal = within(await screen.findByRole('dialog', { name: '批量提醒' }))
  const copied = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined)
  const copy = modal.getByRole('button', { name: '复制到剪贴板' })
  await u.click(modal.getByLabelText('负责人'))
  expect(copy).toBeDisabled()
  await u.click(modal.getByLabelText('责任PM'))
  await u.click(modal.getByLabelText('链接'))
  await u.click(modal.getByLabelText('移除 T32931'))
  expect(modal.getByText('共计提醒条数：1条')).toBeInTheDocument()
  await u.click(copy)
  const value = copied.mock.calls[0][0]
  expect(value).toMatch(/^T32932 .+ @/)
  expect(value).not.toContain('T32931')
  expect(value).not.toContain('#/')
  await u.click(modal.getByLabelText('恢复 T32931'))
  await u.click(modal.getByLabelText('链接'))
  await u.click(copy)
  const restored = copied.mock.calls[1][0]
  copied.mockRestore()
  expect(restored).toContain('#/tasks?id=T32931')
  expect(restored.split('\n')).toHaveLength(2)
  expect(app().data?.rev).toBe(0)
})
it('表格鼠标选值写入，单行文本 Esc 退出、回车保存，版本变更可取消', async () => {
  const u = user()
  render(<App />)
  await u.click(await screen.findByRole('link', { name: '任务' }))
  fireEvent.change(screen.getByLabelText('输入搜索关键词'), { target: { value: 'T32931' } })
  const activate = async (label: string) =>
    u.click(screen.getByRole('button', { name: '编辑' + label + ' T32931' }))
  await activate('优先级')
  await u.click(await screen.findByRole('option', { name: 'P0' }))
  await waitFor(() => expect(app().data?.items[0].priority).toBe('P0'))
  const before = app().data?.items[0].title
  await activate('名称')
  const input = await screen.findByRole('textbox', { name: '名称 T32931' })
  fireEvent.change(input, { target: { value: '撤销' } })
  await u.keyboard('{Escape}')
  expect(app().data?.items[0].title).toBe(before)
  await activate('名称')
  fireEvent.change(await screen.findByRole('textbox', { name: '名称 T32931' }), {
    target: { value: '复核验收' },
  })
  await u.keyboard('{Enter}')
  await waitFor(() => expect(app().data?.items[0].title).toBe('复核验收'))
  await activate('所属版本')
  await u.click(await screen.findByRole('option', { name: '角色动作优化' }))
  const dialog = within(await screen.findByRole('dialog', { name: '版本变更原因' }))
  expect(dialog.getByRole('button', { name: '确认' })).toBeDisabled()
  await u.click(dialog.getByRole('button', { name: '取消' }))
  expect(app().data?.items[0].version).toBe('v1')
})
it('图上插入、删除和恢复同步表格，保存时排除待删除工单', async () => {
  const u = await openForm()
  const form = within(screen.getByRole('dialog', { name: '新建任务' }))
  const chart = within(form.getByRole('region', { name: '工作流程画布' }))
  const act = (name: string) => u.click(chart.getByRole('button', { name }))
  await act('在前端开发后添加工单')
  const editor = within(await screen.findByRole('dialog', { name: '添加工单' }))
  await u.type(editor.getByRole('textbox', { name: '工单名称' }), '变更核验')
  await u.click(editor.getByRole('button', { name: '添加' }))
  const row = () => within(form.getByRole('row', { name: /变更核验/ }))
  await act('删除工单 变更核验')
  expect(row().getByRole('button', { name: '变更核验' })).toBeDisabled()
  await u.click(row().getByRole('button', { name: '恢复' }))
  expect(chart.getByRole('button', { name: '删除工单 变更核验' })).toBeEnabled()
  await act('删除工单 UI 验收')
  await act('恢复工单 UI 验收')
  await act('删除工单 发布就绪')
  await u.type(form.getByLabelText('任务名称'), '测试工单草稿')
  await u.type(form.getByLabelText('任务描述'), '核对编排')
  await u.click(form.getByRole('button', { name: '确定' }))
  await screen.findByRole('dialog', { name: /任务详情 T/ })
  const { workspace } = await request()
  expect(workspace.items[0].tickets.map((t) => t.name)).toEqual([
    '前端开发',
    '变更核验',
    'UI 验收',
    '上线校验',
  ])
  expect(screen.queryByRole('button', { name: '删除工单 变更核验' })).not.toBeInTheDocument()
}, 15000)
async function testCanvas() {
  const { FlowEditor } = await import('../src/features/FlowEditor')
  const source = {
    id: 's',
    name: '开发',
    planned: 8,
    check: false,
    source: true,
    sink: false,
    after: [],
  }
  const target = {
    id: 't',
    name: '复核',
    planned: 4,
    check: true,
    source: false,
    sink: true,
    after: ['s'],
  }
  const save = vi.fn(),
    close = vi.fn()
  useApp.setState({ data: seed() })
  render(<FlowEditor value={[source, target]} save={save} close={close} />)
  const region = screen.getByRole('region', { name: '流程编辑画布' })
  const button = (name: string) => screen.getByRole('button', { name })
  return { region, button, save, close, u: user() }
}
it('完成连线后保留选中与两端高亮，回路阻止保存，删线并重连端点后可提交', async () => {
  const { region, button, save, close, u } = await testCanvas()
  fireEvent.click(button('从复核连线'))
  fireEvent.click(button('连接到开发'))
  expect(button('连线 复核 → 开发')).toHaveAttribute('aria-pressed', 'true')
  expect(button('选择节点 复核').parentElement).toHaveClass('edge-source')
  expect(button('选择节点 开发').parentElement).toHaveClass('edge-target')
  expect(button('连线 开发 → 复核')).toHaveClass('cycle')
  expect(region).toHaveFocus()
  await u.keyboard('{Escape}')
  expect(button('连线 复核 → 开发')).toHaveAttribute('aria-pressed', 'false')
  expect(close).not.toHaveBeenCalled()
  await u.click(button('保存'))
  expect(await screen.findByText('构成回环')).toBeInTheDocument()
  expect(save).not.toHaveBeenCalled()
  await u.keyboard('{Escape}')
  await u.click(button('连线 复核 → 开发'))
  await u.keyboard('{Delete}')
  expect(screen.queryByRole('button', { name: '连线 复核 → 开发' })).not.toBeInTheDocument()
  expect(button('连线 开发 → 复核')).not.toHaveClass('cycle')
  fireEvent.click(button('从开始连线'))
  fireEvent.click(button('连接到开发'))
  fireEvent.click(button('从复核连线'))
  fireEvent.click(button('连接到结束'))
  await u.click(button('保存'))
  expect(save).toHaveBeenCalledTimes(1)
  expect(save.mock.calls[0][0].map((n: { after: string[] }) => n.after)).toEqual([[], ['s']])
})
it('画布右键可取消删除，确认删除后自动衔接前后工单', async () => {
  const { button, u } = await testCanvas()
  fireEvent.contextMenu(button('选择节点 复核'))
  await u.click(button('删除节点'))
  const modal = within(await screen.findByRole('dialog', { name: '删除节点' }))
  await u.click(modal.getByRole('button', { name: '取消' }))
  expect(button('连线 开发 → 复核')).toBeInTheDocument()
  fireEvent.contextMenu(button('选择节点 复核'))
  await u.click(button('删除节点'))
  await u.click(button('确认'))
  expect(screen.queryByRole('button', { name: '选择节点 复核' })).not.toBeInTheDocument()
  expect(button('连线 开发 → 结束')).toBeInTheDocument()
})
it('评论粘贴只替换选区，超长时保留后文且不会拆开表情', async () => {
  const u = user()
  app().go('任务', { id: 'T32931' })
  render(<App />)
  const body = within(await screen.findByRole('dialog', { name: /任务详情 T32931/ }))
  const input = body.getByRole<HTMLTextAreaElement>('textbox', { name: '输入评论' })
  await u.click(input)
  await u.type(input, '前待填后')
  input.setSelectionRange(1, 3)
  await u.paste('验'.repeat(197) + '🎨清单')
  expect(input.value).toBe('前' + '验'.repeat(197) + '后')
  expect(app().toast?.message).toContain('超出部分未插入')
  await waitFor(() => expect(input.selectionStart).toBe(198))
  await u.paste('收')
  expect(input.value).toBe('前' + '验'.repeat(197) + '收后')
  expect(body.getByText('200/200')).toBeInTheDocument()
  await u.click(body.getByRole('button', { name: '提及成员' }))
  expect(app().toast?.message).toBe('评论最多 200 字')
  expect(input.value).toHaveLength(200)
  await u.click(body.getByRole('button', { name: '发送' }))
  await waitFor(() => expect(app().data!.logs[0].text).toBe('前' + '验'.repeat(197) + '收后'))
})
it('宿主未执行原生长度限制时，描述和评论也保持各自上限', async () => {
  const u = user()
  app().go('任务', { id: 'T32931' })
  render(<App />)
  const body = within(await screen.findByRole('dialog', { name: /任务详情 T32931/ }))
  const comment = body.getByRole('textbox', { name: '输入评论' })
  fireEvent.change(comment, { target: { value: '测'.repeat(208) } })
  expect(comment).toHaveValue('测'.repeat(200))
  expect(body.getByText('200/200')).toBeInTheDocument()
  await u.click(body.getByRole('button', { name: '取消' }))
  await u.click(body.getByRole('button', { name: '编辑任务描述' }))
  const field = body.getByRole('textbox', { name: '编辑任务描述' })
  fireEvent.change(field, { target: { value: '测'.repeat(2006) } })
  expect(field).toHaveValue('测'.repeat(2000))
  expect(body.getByText('2000/2000')).toBeInTheDocument()
  await u.click(body.getByRole('button', { name: '加粗' }))
  expect(field).toHaveValue('测'.repeat(2000))
  expect(app().toast?.message).toContain('格式化后超出')
})
it('评论提人可键盘选取，Esc 只收起候选，未发出的内容不变', async () => {
  const u = user()
  app().go('任务', { id: 'T32931' })
  render(<App />)
  const body = within(await screen.findByRole('dialog', { name: /任务详情 T32931/ }))
  const input = body.getByRole('textbox', { name: '输入评论' })
  await u.type(input, '请 @')
  const panel = body.getByRole('listbox', { name: '提及项目成员' })
  expect(input).toHaveAttribute('aria-controls', panel.id)
  await u.keyboard('{ArrowDown}')
  const next = within(panel).getByRole('option', { name: '陈屿' })
  expect(input).toHaveAttribute('aria-activedescendant', next.id)
  await u.keyboard('{Enter}')
  expect(input).toHaveValue('请 @陈屿 ')
  await u.type(input, '@')
  await u.keyboard('{Escape}')
  expect(input).toHaveValue('请 @陈屿 @')
  expect(body.queryByRole('listbox', { name: '提及项目成员' })).not.toBeInTheDocument()
  expect(input).not.toHaveAttribute('aria-activedescendant')
})
it('全屏分栏中回复与提及成员，切回抽屉查看、编辑、删除评论', async () => {
  const u = user()
  app().go('任务', { id: 'T32931' })
  render(<App />)
  const body = within(await screen.findByRole('dialog', { name: /任务详情 T32931/ }))
  const button = (name: string) => body.getByRole('button', { name })
  await u.click(button('全屏详情'))
  await u.click(button('评论留言'))
  await u.click(button('回复'))
  await u.click(button('提及成员'))
  await u.click(body.getByRole('option', { name: '陈屿' }))
  const input = body.getByRole('textbox', { name: '输入评论' })
  expect(input).toHaveValue('@陈屿 ')
  await u.type(input, '请复核状态')
  await u.click(button('发送'))
  await waitFor(() => expect(app().data!.logs[0].replyTo).toBe('l2'))
  expect(app().data!.logs[0].text).toBe('@陈屿 请复核状态')
  await u.click(button('退出全屏详情'))
  await u.click(button('编辑评论'))
  await u.clear(body.getByLabelText('输入评论'))
  await u.type(body.getByLabelText('输入评论'), '已复核')
  await u.click(button('编辑完成'))
  expect(await body.findByText('已复核')).toBeInTheDocument()
  await u.click(button('删除评论'))
  const confirm = within(await screen.findByRole('dialog', { name: '删除评论' }))
  await u.click(confirm.getByRole('button', { name: '删除' }))
  await waitFor(() => expect(body.queryByText('已复核')).toBeNull())
}, 15000)
it('草稿恢复只显示一个对话框，发布后可在创建表单中选择新类型及其默认字段', async () => {
  sessionStorage.clear()
  const u = user()
  app().go('设置', { sub: '任务模版管理' })
  render(<App />)
  const button = (name: string) => screen.findByRole('button', { name })
  const press = async (name: string) => u.click(await button(name))
  await press('新建任务模版')
  await u.type(screen.getByRole('textbox', { name: '名称' }), '插画校验')
  await press('02 任务详情')
  await press('单选')
  await u.clear(screen.getByRole('textbox', { name: '标题' }))
  await u.type(screen.getByRole('textbox', { name: '标题' }), '投放端')
  await u.click(screen.getByRole('combobox', { name: '默认值' }))
  await u.click(await screen.findByRole('option', { name: '选项2' }))
  await press('退出编辑')
  await press('保留草稿并退出')
  await press('新建任务模版')
  expect(screen.getAllByRole('dialog')).toHaveLength(1)
  await press('继续编辑')
  expect(screen.getByRole('textbox', { name: '名称' })).toHaveValue('插画校验')
  await press('发布')
  await button('插画校验')
  const template = app().data!.configs.find((c) => c.name === '插画校验')!
  expect(template.task?.form?.[0].field.defaultValue).toBe('选项2')
  app().edit({ kind: '任务', template: template.id })
  expect(await screen.findByRole('combobox', { name: '投放端' })).toHaveTextContent('选项2')
})
it('排期按人员显示前十条，可展开收起，按状态筛选继续显示全部匹配项', async () => {
  render(<App />)
  fireEvent.click(await screen.findByRole('link', { name: '人力' }))
  const grid = await screen.findByLabelText('排期时间表')
  const lead = within(grid).getByRole('button', { name: /林知夏 \d+个工单/ })
  const group = lead.closest('.time-section')!
  expect(group.querySelectorAll('.line-item')).toHaveLength(10)
  fireEvent.click(screen.getByLabelText('展开更多 林知夏的工单'))
  expect(group.querySelectorAll('.line-item').length).toBeGreaterThan(10)
  fireEvent.click(screen.getByLabelText('收起 林知夏的工单'))
  expect(group.querySelectorAll('.line-item')).toHaveLength(10)
  const status = screen.getByLabelText('按状态筛选排期')
  expect(status.tagName).toBe('BUTTON')
  fireEvent.click(status)
  fireEvent.click(await screen.findByRole('option', { name: '进行中' }))
  expect(status).toHaveTextContent('进行中')
  const stateCells = Array.from(grid.querySelectorAll('.line-item .time-col-状态'))
  expect(stateCells.length).toBeGreaterThan(0)
  expect(stateCells.every((el) => el.textContent === '进行中')).toBe(true)
})
it('工作台可折叠工单，能同时看到并行验收，个人待办的工单保留任务归属', async () => {
  render(<App />)
  let table = within(await screen.findByRole('table', { name: '任务列表' }))
  expect(table.getByText('UI 验收')).toBeInTheDocument()
  fireEvent.click(table.getByLabelText('收起当前工单 T32931'))
  expect(table.queryByText('UI 验收')).toBeNull()
  fireEvent.click(table.getByLabelText('展开当前工单 T101366'))
  expect(table.getByText('交互评审')).toBeInTheDocument()
  expect(table.getByText('视觉验收')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: '我负责的' }))
  expect(await screen.findByRole('heading', { name: '我负责的' })).toBeInTheDocument()
  table = within(screen.getByRole('table', { name: '任务列表' }))
  expect(table.getByLabelText('收起当前工单 T32931')).toHaveAttribute('aria-expanded', 'true')
  fireEvent.click(screen.getByRole('button', { name: '我的待办' }))
  fireEvent.click(await screen.findByRole('button', { name: /^任务 \d+$/ }))
  table = within(screen.getByRole('table', { name: '任务列表' }))
  expect(table.getByText('交互评审').closest('tr')).toHaveTextContent('工单批量提醒与进度回显')
  expect(table.queryByLabelText('收起当前工单 T32931')).toBeNull()
})
it('示例附件以本地资源交付，含五张可预览插画和一份验收清单', async () => {
  const { commentExamples } = await import('../src/domain/examples')
  expect(commentExamples).toHaveLength(6)
  for (const example of commentExamples) {
    const blob = await getFile(example.id)
    expect(blob?.size).toBe(example.bytes)
    expect(blob?.type).toBe(example.mime)
    if (example.mime === 'text/plain') expect(await blob?.text()).toContain('补填后可继续')
    else expect(await blob?.slice(8, 12).text()).toBe('WEBP')
  }
})
it('视频附件使用正确的媒体类型，评论允许六项，事项最多五项', () => {
  const file = new File(['test'], '片段.webm', { type: 'video/webm' })
  const first = Array.from({ length: 5 }, (_, i) => ({
    id: 'file-' + i,
    name: i + '.txt',
    bytes: 2,
    mime: 'text/plain',
  }))
  expect(validateFile(file, first)).toContain('5 个')
  expect(validateFile(file, first, 6)).toBe('')
  expect(validateFile(new File(['x'], 'bad.txt', { type: 'video/mp4' }), [])).toContain('文件类型')
})
it('描述列与操作列重叠时先滚动至可见区域，键盘和指针均能进入编辑', async () => {
  const u = user()
  render(<App />)
  await u.click(await screen.findByRole('link', { name: '任务' }))
  fireEvent.change(screen.getByLabelText('输入搜索关键词'), { target: { value: 'T32931' } })
  await u.click(screen.getByRole('button', { name: /自定义列/ }))
  const columns = within(await screen.findByRole('dialog', { name: '选择表头' }))
  await u.click(columns.getByRole('checkbox', { name: '描述' }))
  await u.click(columns.getByRole('button', { name: '确定' }))
  const edit = await screen.findByRole('button', { name: '编辑描述 T32931' })
  const cell = edit.closest<HTMLElement>('[data-edit]')!
  const table = cell.closest<HTMLElement>('[role="region"]')!
  const edge = within(table).getByRole('columnheader', { name: '操作' })
  expect(table.style.getPropertyValue('--grid-end')).toBe('92px')
  vi.spyOn(edge, 'getBoundingClientRect').mockReturnValue(new DOMRect(1799, 270, 92, 41))
  vi.spyOn(cell, 'getBoundingClientRect').mockReturnValue(new DOMRect(1637, 311, 260, 41))
  fireEvent.keyDown(cell, { key: 'F2' })
  const dialog = async () => within(await screen.findByRole('dialog', { name: '富文本弹窗' }))
  await dialog()
  expect(table.scrollLeft).toBe(98)
  await u.click((await dialog()).getByRole('button', { name: '取消' }))
  await u.click(edit)
  expect((await dialog()).getByRole('button', { name: '取消' })).toBeEnabled()
})
it('任务表单根据字段类型展示数字范围、富文本和可清空的日期区间默认值', async () => {
  sessionStorage.clear()
  const u = user()
  app().go('设置', { sub: '任务模版管理' })
  render(<App />)
  const press = async (name: string) => u.click(await screen.findByRole('button', { name }))
  await press('新建任务模版')
  await press('02 任务详情')
  await press('数字')
  const minimum = screen.getByRole('spinbutton', { name: '最小数值' })
  const maximum = screen.getByRole('spinbutton', { name: '最大数值' })
  const field = screen.getByRole('textbox', { name: '默认值' })
  fireEvent.change(minimum, { target: { value: '5' } })
  fireEvent.change(maximum, { target: { value: '3' } })
  fireEvent.change(field, { target: { value: '7' } })
  expect(minimum).toHaveAttribute('aria-invalid', 'true')
  expect(field).toHaveAttribute('aria-invalid', 'true')
  expect(screen.getByText('默认值须在数值范围内')).toBeInTheDocument()
  fireEvent.change(maximum, { target: { value: '8' } })
  expect(minimum).not.toHaveAttribute('aria-invalid')
  expect(field).not.toHaveAttribute('aria-invalid')
  await press('富文本')
  await press('下划线')
  expect(within(screen.getByRole('button', { name: '配置 富文本' })).getByText('文字').tagName).toBe('U')
  await press('日期区间')
  const choose = async (name: string) => {
    await u.click(screen.getByRole('combobox', { name: '日期区间默认值类型' }))
    await u.click(await screen.findByRole('option', { name }))
  }
  await choose('固定值')
  expect(screen.getByRole('button', { name: '打开默认值日历' })).toBeEnabled()
  await choose('不设置')
  expect(screen.queryByRole('button', { name: '打开默认值日历' })).toBeNull()
})
it('切换人力筛选布局时卸载旧菜单，只保留已确认条件，未提交的草稿不生效', async () => {
  vi.stubGlobal('ResizeObserver', undefined)
  const u = user()
  render(<App />)
  await u.click(await screen.findByRole('link', { name: '人力' }))
  const status = () => screen.getByRole('combobox', { name: '按状态筛选排期' })
  const compact = () => screen.getByRole('button', { name: /设置筛选条件/ })
  const tools = status().closest<HTMLElement>('.schedule-tools')!
  const resize = (width: number) => {
    vi.spyOn(tools, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, width, 36))
    fireEvent(window, new Event('resize'))
  }
  await u.click(status())
  await u.click(await screen.findByRole('option', { name: '进行中' }))
  await u.click(status())
  resize(960)
  expect(screen.queryByRole('listbox')).toBeNull()
  await u.click(compact())
  expect(status()).toHaveTextContent('进行中')
  await u.click(status())
  await u.click(await screen.findByRole('option', { name: '已完成' }))
  expect(status()).toHaveTextContent('已完成')
  await u.click(status())
  resize(1500)
  expect(screen.queryByRole('listbox')).toBeNull()
  expect(screen.queryByRole('heading', { name: '设置筛选条件' })).toBeNull()
  expect(status()).toHaveTextContent('进行中')
  resize(1050)
  await u.click(compact())
  expect(status()).toHaveTextContent('进行中')
})
it('非固定列可用键盘调整到 86 像素，恢复后保持选择与筛选结果', async () => {
  app().go('任务', { sub: 'critical' })
  render(<App />)
  const width = await screen.findByRole('separator', { name: '调整负责人列宽' })
  expect(width).toHaveAttribute('aria-valuenow', '120')
  fireEvent.click(screen.getByLabelText('选择 T101368'))
  for (let j = 0; j < 4; j++) fireEvent.keyDown(width, { key: 'ArrowLeft' })
  expect(width).toHaveAttribute('aria-valuenow', '86')
  fireEvent.keyDown(width, { key: 'ArrowRight', shiftKey: true })
  expect(width).toHaveAttribute('aria-valuenow', '87')
  fireEvent.keyDown(width, { key: 'Home' })
  expect(width).toHaveAttribute('aria-valuenow', '120')
  expect(screen.getByLabelText('选择 T101368')).toBeChecked()
  expect(screen.getByText('共 2 条任务数据，8 条工单数据')).toBeInTheDocument()
})
it('管线预览保持四行并行工单、汇合和键盘可选状态', async () => {
  const nodes = templatePipeline().steps.find((s) => s.id === 'step13')!.workflow!
  const select = vi.fn()
  render(<PipeGraph nodes={nodes} selected={nodes[2].id} onSelect={select} />)
  const area = screen.getByRole('region', { name: '工作流程预览' })
  const cards = within(area).getAllByRole('button')
  expect(cards.map((b) => b.style.top)).toEqual(['12px', '64px', '116px', '168px', '90px'])
  expect(
    parseInt(cards[4].style.left) - parseInt(cards[0].style.left) - parseInt(cards[0].style.width),
  ).toBe(48)
  expect(cards[2]).toHaveAttribute('aria-pressed', 'true')
  cards[4].focus()
  await user().keyboard('{Enter}')
  expect(select).toHaveBeenCalledWith(nodes[4].id)
})
it('指定组只露出一个标签和余数，查看只读字段时仍保留选中值', () => {
  useApp.setState({ data: seed() })
  const f = blankField('任务', '人员单选')
  f.name = '人员选择'
  f.field!.groups = ['group:设计组', 'group:前端组', 'team:产品策划']
  f.field!.showAll = true
  const write = vi.fn()
  const view = render(<FieldDefinition field={f} write={write} />)
  expect(screen.getByText('+2')).toBeVisible()
  expect(screen.getAllByRole('button', { name: /^移除/ })).toHaveLength(1)
  view.rerender(<FieldDefinition compact disabled field={f} write={write} />)
  expect(screen.getByRole('combobox', { name: '指定组' })).toBeDisabled()
  expect(screen.getByRole('radio', { name: '指定组' })).toBeChecked()
  expect(screen.getByRole('checkbox', { name: '是否显示所有成员' })).toBeChecked()
  expect(screen.queryByRole('button', { name: /^移除/ })).toBeNull()
  expect(write).not.toHaveBeenCalled()
})
it('子任务分别标出停用类型、离开项目的成员及锁定版本，收起依赖图后保留编辑状态', async () => {
  const w = seed()
  w.members.find((m) => m.id === 'u2')!.removed = true
  w.configs.find((t) => t.id === 'a1')!.active = false
  useApp.setState({ data: w })
  const rows = [
    { id: 'dep1', name: '资源制作', template: 'a1', after: [], owner: 'u2' },
    {
      id: 'dep2',
      name: '走查',
      template: 'a0',
      after: ['dep1'],
      pm: 'u2',
      version: w.versions.find((v) => v.lockIn)!.id,
    },
    { id: 'dep3', name: '验收', template: 'a2', after: ['dep2'] },
  ]
  render(<ChildPlanEditor value={{ prefix: true, rows }} set={vi.fn()} />)
  const box = (name: string) => screen.getByRole('combobox', { name })
  expect(box('子任务类型 1')).toHaveAccessibleDescription('子任务类型已被删除或停用')
  expect(box('子任务负责人 1')).toHaveAccessibleDescription('选择成员已离职')
  expect(box('子任务责任PM 2')).toHaveAccessibleDescription('选择成员已离职')
  expect(box('子任务所属版本 2')).toHaveAccessibleDescription('子任务版本不可移入')
  expect(box('子任务类型 2')).not.toHaveAttribute('aria-invalid')
  expect(box('子任务类型 3')).toHaveAccessibleDescription('子任务类型已改为任务集')
  const toggle = screen.getByRole('button', { name: /[收展].依赖图/ })
  const u = user()
  if (toggle.getAttribute('aria-expanded') === 'true') await u.click(toggle)
  expect(screen.queryByRole('region', { name: '子任务依赖图' })).toBeNull()
  await u.click(toggle)
  expect(screen.getByRole('region', { name: '子任务依赖图' })).toBeVisible()
  expect(box('子任务负责人 1')).toHaveAttribute('aria-invalid', 'true')
})
it('任务集在当前编排步骤标出失效类型，选回有效类型后自行解除', async () => {
  const w = seed()
  const value = w.configs.find((entry) => entry.id === 'a2')!
  const draft = {
    ...value,
    task: {
      ...value.task,
      mode: '任务集' as const,
      children: {
        prefix: true,
        rows: [{ id: 'check-row', name: '示例任务', template: 'a1', after: [] }],
      },
    },
  }
  w.configs.find((entry) => entry.id === 'a1')!.active = false
  useApp.setState({ data: w })
  sessionStorage.clear()
  render(<TaskTemplate value={draft} close={vi.fn()} />)
  const u = user()
  const step = screen.getByRole('button', { name: '03 任务编排' })
  await u.click(step)
  expect(step).toHaveAccessibleDescription('子任务类型已被删除或停用')
  const picker = screen.getByRole('combobox', { name: '子任务类型 1' })
  await u.click(picker)
  expect(screen.getByRole('option', { name: '美术资产任务' })).toHaveAttribute('aria-disabled', 'true')
  await u.click(screen.getByRole('option', { name: '标准任务' }))
  expect(picker).not.toHaveAttribute('aria-invalid')
  expect(step).not.toHaveAttribute('aria-description')
  sessionStorage.clear()
})
