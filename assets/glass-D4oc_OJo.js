import{a as e,n as t,p as n,r,t as i}from"./controls-Dxzfe_M6.js";import{Bt as a,Jt as o,O as s,ht as c,zt as l}from"./index-CoZW-b7n.js";import{glassSkin as u}from"./glass-skin-CoPJSCSl.js";import{a as d,i as f,n as p,r as m}from"./page-DJeWRNVC.js";import"./glass-collection-BSMC63Kv.js";var h=o();function g({title:t,format:n,buttonState:o,onTitleChange:s,onFormatChange:c,onPreview:u}){let f=t.trim()?void 0:`请输入封面标题`,p=o===`pending`;return(0,h.jsxs)(`form`,{className:`eu-proof-fields`,onSubmit:e=>{e.preventDefault(),!f&&o===`ready`&&u()},children:[(0,h.jsx)(r,{label:`封面标题`,value:t,maxLength:40,error:f,onChange:e=>s(e.currentTarget.value)}),(0,h.jsx)(e,{label:`封面画幅`,value:n,onChange:e=>c(e.currentTarget.value),children:d.map(e=>(0,h.jsx)(`option`,{value:e.id,children:e.label},e.id))}),(0,h.jsx)(i,{type:`submit`,variant:`outline`,"aria-haspopup":`dialog`,pending:p,isDisabled:!!f||o===`disabled`,children:p?(0,h.jsxs)(h.Fragment,{children:[`准备预览`,(0,h.jsx)(a,{size:16,"data-eu-icon-state":`pending`,"aria-hidden":`true`})]}):(0,h.jsxs)(h.Fragment,{children:[`预览封面`,(0,h.jsx)(l,{size:16,"data-eu-icon-action":`expand`,"aria-hidden":`true`})]})})]})}var _=m(`import { LoaderCircle, Maximize2 } from 'lucide-react'
import { GlassButton, GlassField, GlassSelect } from '../../src/glass/index.js'
import { formats, type CoverFormProps } from './model.js'

export function CoverForm({ title, format, buttonState, onTitleChange, onFormatChange, onPreview }: CoverFormProps) {
  const error = title.trim() ? undefined : '请输入封面标题'
  const pending = buttonState === 'pending'
  return <form className="eu-proof-fields" onSubmit={event => {
    event.preventDefault()
    if (!error && buttonState === 'ready') onPreview()
  }}>
    <GlassField label="封面标题" value={title} maxLength={40} error={error}
      onChange={event => onTitleChange(event.currentTarget.value)} />
    <GlassSelect label="封面画幅" value={format}
      onChange={event => onFormatChange(event.currentTarget.value)}>
      {formats.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
    </GlassSelect>
    <GlassButton type="submit" variant="outline" aria-haspopup="dialog" pending={pending}
      isDisabled={Boolean(error) || buttonState === 'disabled'}>
      {pending ? <>准备预览<LoaderCircle size={16} data-eu-icon-state="pending" aria-hidden="true" /></> : <>预览封面<Maximize2 size={16} data-eu-icon-action="expand" aria-hidden="true" /></>}
    </GlassButton>
  </form>
}
`,p,`glass`);function v({open:e,onOpenChange:n,sheet:r,title:i,children:a}){return(0,h.jsx)(t,{open:e,onOpenChange:n,title:i,variant:r?`sheet`:`dialog`,className:r?`eu-proof-drawer`:`eu-proof-modal`,hideFooter:!0,closeButtonLabel:`关闭`+i,children:a})}function y(e){let{resolvedMode:t,reducedMotion:r}=c();return(0,h.jsx)(n,{mode:t,motion:r?`reduced`:`system`,className:`eu-proof-glass`,children:(0,h.jsx)(s.Provider,{value:u,children:(0,h.jsx)(f,{...e,Form:g,Overlay:v,code:_})})})}export{y as default};