import { useState } from 'react'
import * as normal from '../../src/index.js'
import * as liquid from '../../src/glass/index.js'
import { Folder, Heart, Image, Star } from '../../src/icons/index.js'

const glassKit = {
  DirectionProvider: liquid.GlassDirectionProvider, useDirection: liquid.useGlassDirection,
  Sidebar: liquid.GlassSidebar, Command: liquid.GlassCommand, Toggle: liquid.GlassToggle,
  ToggleGroup: liquid.GlassToggleGroup, Collapsible: liquid.GlassCollapsible, Table: liquid.GlassTable,
  Item: liquid.GlassItem, Typography: liquid.GlassTypography,
}
const albums = [
  {id:'hills', label:'山野', count:18}, {id:'shore', label:'海岸', count:7}, {id:'trees', label:'林间', count:12},
]

export function Foundations({glass = false}: {glass?: boolean}) {
  const kit = glass ? glassKit : normal
  const [rtl, setRTL] = useState(false)
  return <kit.DirectionProvider dir={rtl ? 'rtl' : 'ltr'}>
    <Workspace kit={kit} change={setRTL}/>
  </kit.DirectionProvider>
}

function Workspace({kit, change}: {kit: typeof glassKit, change: (next:boolean) => void}) {
  const { Sidebar, Command, Toggle, ToggleGroup, Collapsible, Table, Item, Typography, useDirection } = kit
  const [current, select] = useState('hills')
  const [liked, setLiked] = useState<string[]>([])
  const [format, setFormat] = useState('raw')
  const rtl = useDirection() === 'rtl'
  const album = albums.find(item => item.id === current)!
  const saved = liked.includes(current)
  function favorite() { setLiked(saved ? liked.filter(id => id !== current) : [...liked,current]) }
  const show = (id:string) => select(id === 'saved' ? liked[0] : id)
  return <div className="eu-review-workspace">
    <Sidebar label="图库" storageKey="eu-review-rail" header={<strong>照片</strong>}
      items={[{id:'albums',label:'我的影集',icon:<Folder size={18}/>,children:albums},
        {id:'saved',label:'最近收藏',badge:liked.length,icon:<Star size={18}/>,disabled:!liked.length}]}
      activeItem={current} onNavigate={show}/>
    <div className="eu-review-grid">
      <Item title={album.label} media={<Image size={24}/>} description={album.count + ' 张照片'}
        actions={<Toggle pressed={saved} onPressedChange={favorite}><Heart size={16}/>收藏</Toggle>}/>
      <Command label="影集命令" items={[
        {id:'open',group:'浏览',label:'打开影集',keywords:['open'],children:albums},
        {id:'save',group:'操作',label:saved ? '取消收藏' : '收藏影集',shortcut:'Mod+K'},
      ]} onSelect={item => item.id === 'save' ? favorite() : show(item.id)}/>
      <div className="eu-review-line">
        <ToggleGroup label="导出格式" required value={format} onValueChange={setFormat}
          options={[{value:'raw',label:'原图'},{value:'web',label:'网页'},{value:'print',label:'印刷'}]}/>
        <Toggle pressed={rtl} onPressedChange={change}>从右向左</Toggle>
      </div>
      <Collapsible defaultOpen trigger={open => open ? '收起导出清单' : '查看导出清单'}>
        <Table>
          <Table.Caption>导出清单</Table.Caption>
          <Table.Header><Table.Row><Table.Head scope="col">影集</Table.Head><Table.Head scope="col">格式</Table.Head></Table.Row></Table.Header>
          <Table.Body><Table.Row><Table.Head scope="row">{album.label}</Table.Head><Table.Cell>{format.toUpperCase()}</Table.Cell></Table.Row></Table.Body>
          <Table.Footer><Table.Row><Table.Cell colSpan={2}>共 {album.count} 张</Table.Cell></Table.Row></Table.Footer>
        </Table>
      </Collapsible>
      <Typography reading>
        <h2>导出说明</h2>
        <p>导出副本会保留影集内的照片顺序。</p>
        <blockquote>原图保留拍摄信息。分享前请核对位置数据。</blockquote>
        <ul><li>网页版本适合在线浏览。</li><li>印刷版本保留高分辨率。</li></ul>
      </Typography>
    </div>
  </div>
}
