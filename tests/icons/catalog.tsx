import { cloneElement, type ReactElement, type CSSProperties } from 'react'
import {
  ArrowUpRight, BookOpen, CircleAlert, Code2, Copy, Download, Droplets, Heart, Info,
  Layers2, Maximize2, Moon, PanelRightOpen, Plus, RotateCcw, Save, Search, SearchX, Sun, Wifi, X,
  type Glyph,
} from '../../src/icons/index.js'
import { componentIcons, repositoryIcon } from '../../preview/gallery/component-icons.js'
import { LevelIcon } from '../../preview/gallery/level-icon.js'
import { ConfirmationGlyph } from '../../src/components/confirmation-glyph.js'

export type Skin = 'default' | 'glass'
export type Specimen = {
  id: string
  label: string
  note: string
  size: number
  changed?: boolean
  entry?: boolean
  draw: (on: boolean) => ReactElement
}

// Drive the same custom property as a result's aria-selected or a focused
// button. The runner never supplies a transform, keyframe or easing function.
function interactive(icon: ReactElement, on: boolean) {
  return cloneElement(icon as ReactElement<{style: CSSProperties}>, {
    style: { '--eu-icon-engaged': on ? 1 : 0 } as CSSProperties,
  })
}

function component(id: string, label: string, note: string, changed = true): Specimen {
  return { id, label, note, size: 18, changed, draw: on => interactive(componentIcons[id], on) }
}

function action(id: string, label: string, note: string, Glyph: Glyph, size = 16): Specimen {
  return { id, label, note, size, draw: on => interactive(
    <Glyph data-eu-icon-action={id} aria-hidden="true" size={size} />, on) }
}

export function specimens(skin: Skin) {
  const glass = skin === 'glass'
  const components = [
    component('buttons', '按钮', '光标移向按钮，按钮本身保持原位。'),
    component('notes', '多行输入与复选', '文字从行首伸展，输入区域保持不动。'),
    component('toast', '确认与通知', '完成消息从底部轻轻上移。'),
    component('scroll', '滚动区域', '滚动条沿内容边缘下移。'),
    component('fields', '输入框', '输入框轮廓不动，插入光标向右移一格。'),
    component('select', '下拉选择', '箭头上下翻折，表示展开和收起。'),
    component('slider', '滑块', '一个圆钮沿单条轨道滑动，轨道两端不变。'),
    ...(glass ? [
      component('tabs', '页签', '选中页签滑到另一侧。'),
      component('popover', '交互浮层', '浮层从触发点上方升起。'),
      component('switch', '开关', '实心圆钮从关滑到开，左右留白相同。'),
      component('segmented', '分段选择', '选中块在同一组内平移。', false),
      component('sheet', '浮动抽屉', '面板从右侧向内展开，外框保持不动。'),
      component('tooltip', '提示', '信息标记轻轻上移，气泡留在原位。'),
    ] : [
      component('selection', '复选', '勾号在方框内放大至原尺寸，停住后不回弹。'),
      component('tabs', '标签页', '实心页签贴住内容框，切换时滑到另一侧。'),
      component('accordion', '折叠面板', '箭头从向右转为向下，指向展开的内容。'),
      component('popover', '浮层', '浮层从短横标记上方升起，触发点不动。'),
      component('resizable', '可调整分栏', '握柄与分隔线一起右移，左栏变宽、右栏变窄。'),
      component('feedback', '状态反馈', '铃铛绕挂点轻偏六度，停止后不重复摇摆。'),
    ]),
    component(glass ? 'dialog' : 'modal', '模态弹窗', '带标题和确认按钮的弹窗从中心展开。'),
    component(glass ? 'surface' : 'card', '卡片', '只延长标题，保持内容与容器对齐。', false),
    component('menu', '操作菜单', '向右提示当前命令。'),
    component('table', '数据表格', '行边界下移，表头与列保持原位。'),
    component('dates', '日历与日期选择', '日期标记向后移动一格。'),
    component('navigation', '分页导航', '当前页保持原位，右箭头指向下一页。'),
    component('skeleton', '骨架加载', '用头像和两行占位表示内容尚未就绪，短行延长一次。'),
  ]
  const actions = [
    action('focus', '搜索', '镜片扩大，手柄随镜片边缘移动。', Search),
    action('book', '接入指南', '书脊固定，两页向外舒展。', BookOpen),
    action('code', '查看代码', '斜线两侧的尖括号向外分开。', Code2),
    action('copy', '复制', '前后两张纸沿对角线分开。', Copy),
    action('download', '下载', '箭头落向托盘，托盘保持不动。', Download),
    action('expand', '放大预览', '对角的箭头分别移到画面两端。', Maximize2),
    action('launch', '打开链接', '箭头沿右上方向移出。', ArrowUpRight, 14),
    { id: 'repository', label: '代码仓库', note: '文件夹保持原位，代码标记轻轻上提。',
      size: 18, changed: true, draw: (on: boolean) => interactive(repositoryIcon, on) },
    action('add', '添加', '加号从中心向外展开。', Plus),
    action('favorite', '收藏', '轻微放大心形，预示可收藏。', Heart),
    action('dismiss', '清空', '叉号向内收拢。', X, 14),
    action('info', '查看信息', '圆框不动，信息标记上移。', Info, glass ? 18 : 16),
    action('day', '浅色模式', '光线从太阳中心向外延伸。', Sun, 18),
    action('night', '深色模式', '月牙绕中心轻转。', Moon, 18),
    action('layers', '默认风格', '两层向上下分开。', Layers2),
    action('drops', '液态玻璃', '小水滴朝下移动。', Droplets),
    ...(glass ? [
      action('save', '保存', '上方的写入槽向下移动。', Save),
      action('reset', '重置', '箭头向回转，指示恢复原值。', RotateCcw, 14),
      action('reveal', '打开抽屉', '分隔线与箭头一起向内移动。', PanelRightOpen),
    ] : []),
  ]
  const states: Specimen[] = [
    { id:'volume', label:'音量', note:'音量升高，外侧声波变得清晰。', size:glass ? 19 : 16,
      draw:on => <LevelIcon kind="volume" size={glass ? 19 : 16} value={on ? 90 : 20} /> },
    glass
      ? { id:'signal', label:'无线连接', note:'接通时去掉斜线，信号从内向外亮起。', size:17,
        draw:on => <Wifi size={17} aria-hidden="true" data-eu-icon-state="signal" data-on={on}>
          <path className="eu-signal-off" d="M3 3l18 18" /></Wifi> }
      : { id:'brightness', label:'亮度', note:'亮度升高，光线伸长并提亮。', size:16,
        draw:on => <LevelIcon kind="brightness" value={on ? 100 : 15} /> },
    { id:'confirm', label:'完成', note:'从短笔向下，再向右上方勾起。', size:16, entry:true,
      draw:() => <ConfirmationGlyph /> },
    { id:'error', label:'校验错误', note:'保持圆框可见，只显现感叹号。', size:14, entry:true,
      draw:() => <CircleAlert data-eu-icon-entry="danger" size={14} aria-hidden="true" /> },
    { id:'empty', label:'无搜索结果', note:'放大镜内的叉号出现一次。', size:28, entry:true,
      draw:() => <SearchX data-eu-icon-entry="empty-search" size={28} aria-hidden="true" /> },
  ]
  return [
    { name:'组件', items: components },
    { name:'常用操作', items: actions },
    { name:'状态反馈', items: states },
  ]
}
